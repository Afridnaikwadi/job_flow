// Decides which profile value (if any) belongs in a form field.
// Pure logic with no DOM or chrome.* access, so it can be reused and tested alone.
//
// Guiding rule: an empty field is easy to spot, a wrong answer is not.
// When a label is ambiguous, don't match it.
var JobFlowMatcher = (() => {
  const KEY_NAMES = {
    fullName: 'Full name',
    firstName: 'First name',
    lastName: 'Last name',
    email: 'Email',
    phone: 'Phone',
    location: 'Location',
    city: 'City',
    country: 'Country',
    linkedin: 'LinkedIn',
    github: 'GitHub',
    yearsExperience: 'Years of experience'
  };

  // Standard autocomplete tokens. null = a known field we have no value for.
  const AUTOCOMPLETE = {
    'name': 'fullName',
    'given-name': 'firstName',
    'family-name': 'lastName',
    'email': 'email',
    'tel': 'phone',
    'address-level2': 'city',
    'country-name': 'country',
    'country': 'country',
    'additional-name': null,
    'nickname': null,
    'username': null,
    'organization': null,
    'organization-title': null,
    'street-address': null,
    'address-line1': null,
    'address-line2': null,
    'address-level1': null,
    'postal-code': null,
    'tel-country-code': null,
    'tel-extension': null
  };

  // The field is about someone or something other than the applicant.
  const NOT_APPLICANT = /\b(company|employer|organi[sz]ation|business|school|university|college|references?|referees?|referrer|referral|referred|emergency|manager|supervisor|recruiter|spouse|father|mother|parent|guardian|user ?name|nick ?name|middle|maiden|former|previous|preferred|desired|password)\b/;

  // Sections about other people or past jobs, where the user's own answers don't belong.
  const OTHER_SECTION = /\b(references?|referees?|referrer|referral|emergency|spouse|father|mother|parent|guardian|former|previous|past)\b/;

  // Agreeing to something is the user's own decision, so these are never answered.
  // "Are you legally authorized to work in India?" is a fact, and is fine.
  const CONSENT = /\b(consents?|i agree|you agree|agree (to|with|that)|acknowledge\w*|i certify|certify that|i attest|i declare|declaration|i confirm|confirm that|i have read|i understand|i authori[sz]e)\b/;
  // Only in the question: "Newsletter" is a fair answer to "How did you hear about us?"
  const CONSENT_TOPIC = /\b(privacy (policy|notice|statement)|terms (and|of)|gdpr|data (processing|protection|retention)|background (check|verification|screening)|contact me|keep me|newsletter|subscribe|opt in|cookies?)\b/;
  const TYPES_WITH_OPTIONS = ['choice', 'checkbox', 'checkboxes', 'select', 'dropdown'];

  const YES_NO_QUESTION = /^(do|does|did|are|is|was|were|can|could|will|would|have|has|may|should)\b/;

  const PHONE = /^(phone|telephone|tel|mobile|cell|cellphone)$/;
  const NAME = /^(names?|fullname|firstname|lastname|fname|lname|forename|surname)$/;
  const PLACE = /^(location|city|town|country)$/;
  const EXPERIENCE = /^(experience|exp)$/;

  // Words that don't change what a label is asking for.
  const FILLER = new Set((
    'a an the your you my me i we us our please enter provide type here what which where who is are do does ' +
    'to of for in on at as per and or with this it be can will ' +
    'required optional field form input text job application applicant candidate ' +
    'full complete legal official first last given family number no nr num address primary main personal ' +
    'home work contact current currently live living based located reside residence id passport ' +
    'resume cv best reach s' // "s" is left over from "name(s)" and "applicant's"
  ).split(' '));

  const EXPERIENCE_FILLER = new Set((
    'how many much total overall work working professional number of years year yrs yr ' +
    'do you have your the in a please enter what is required optional job application'
  ).split(' '));

  // Words that may surround a custom field's name without changing the question.
  // "current", "expected", "previous", "why" and "not" are left out on purpose.
  const CUSTOM_FILLER = new Set(stemmed(
    'a an the your you my me i we us our please enter provide type here select choose mention specify share tell ' +
    'what when which how long much is are do does can will if any applicable to of for in on at as per and or with ' +
    'this it be s required optional field name details no nr num number full complete applicant candidate ' +
    'one official willing ready able days weeks months annual annum pa lpa lakhs lacs inr rs rupees'
  ));

  // Different names for the same question. If one of the user's names is in a group,
  // the whole group matches. Only add names that always mean the same thing: in India
  // a college and its university differ, and so do current and permanent address.
  const SYNONYMS = [
    ['notice period', 'joining time', 'joining period'],
    ['current ctc', 'current salary', 'current compensation', 'present ctc', 'present salary'],
    ['expected ctc', 'expected salary', 'expected compensation', 'salary expectation', 'desired salary'],
    ['current company', 'current employer', 'current organization', 'current organisation', 'present company', 'present employer'],
    ['current job title', 'current designation', 'current role', 'current position'],
    ['skills', 'key skills', 'skill set'],
    ['graduation year', 'passing year', 'year of passing', 'year of graduation', 'passout year'],
    ['pincode', 'pin code', 'postal code', 'postcode', 'zip code', 'zipcode', 'zip'],
    ['address', 'street address'],
    ['date of birth', 'birth date', 'dob'],
    ['gender', 'sex', 'gender identity'],
    ['cgpa', 'gpa'],
    ['portfolio', 'portfolio link', 'portfolio url', 'portfolio website']
  ].map(group => group.map(stemmed));

  function normalize(text) {
    return (text || '')
      .replace(/\S+@\S+/g, ' ') // sample addresses such as you@company.com
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/e-mail/g, 'email')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  // Treats "skills" and "skill" as the same word.
  function stemmed(text) {
    return text.split(' ').filter(Boolean).map(word => (word.length > 3 ? word.replace(/s$/, '') : word));
  }

  // Returns a profile key, null ("recognised, but must not be filled"),
  // or undefined ("this text says nothing useful").
  function classify(rawText) {
    const text = normalize(rawText);
    if (!text) return undefined;
    if (NOT_APPLICANT.test(text) || YES_NO_QUESTION.test(text)) return null;

    if (/\blinked ?in\b/.test(text)) return 'linkedin';
    if (/\bgit ?hub\b/.test(text)) return 'github';
    if (/\bemail\b/.test(text)) return 'email';

    const words = text.split(' ');
    const mentions = core => words.some(word => core.test(word));
    const asksOnlyFor = (core, filler = FILLER) =>
      words.every(word => core.test(word) || filler.has(word));

    if (mentions(PHONE)) return asksOnlyFor(PHONE) ? 'phone' : null;

    if (mentions(EXPERIENCE)) {
      // "Years of Python experience" is a different question from total experience.
      return asksOnlyFor(EXPERIENCE, EXPERIENCE_FILLER) ? 'yearsExperience' : null;
    }

    if (mentions(NAME)) {
      if (!asksOnlyFor(NAME)) return null;
      const first = mentions(/^(first|given|fname|forename|firstname)$/);
      const last = mentions(/^(last|family|surname|lname|lastname)$/);
      if (first === last) return 'fullName';
      return first ? 'firstName' : 'lastName';
    }

    if (mentions(PLACE)) {
      if (!asksOnlyFor(PLACE)) return null;
      const city = mentions(/^(city|town)$/);
      const country = mentions(/^country$/);
      if (city === country) return 'location';
      return city ? 'city' : 'country';
    }

    return undefined;
  }

  // field: one entry from JobFlow.detectFields() in content.js
  function matchField(field) {
    // e.g. a "References" section containing a plain "Email" field.
    if (NOT_APPLICANT.test(normalize(field.section))) return null;

    const key = findKey(field);
    // "Email" next to a checkbox means something else, such as how to be contacted.
    if (field.type === 'checkbox' || field.type === 'checkboxes') return null;
    if (field.type === 'choice' && !['location', 'city', 'country', 'yearsExperience'].includes(key)) return null;
    // Long-form questions aren't answered by a link, an email or a number.
    if (field.type === 'textarea' && !['fullName', 'location'].includes(key)) return null;
    return key;
  }

  function findKey(field) {
    const fromLabel = classify(field.label);
    if (fromLabel === null) return null;

    const token = (field.autocomplete || '').toLowerCase().trim().split(/\s+/).pop();
    if (Object.hasOwn(AUTOCOMPLETE, token)) return AUTOCOMPLETE[token];

    // A bare "Name" label may still belong to e.g. name="company".
    const aboutOthers = [field.name, field.id].some(text => NOT_APPLICANT.test(normalize(text)));
    if (fromLabel === 'fullName' && aboutOthers) return null;
    if (fromLabel) return fromLabel;

    for (const text of [field.name, field.id, field.placeholder]) {
      const key = classify(text);
      if (key !== undefined) return key;
    }

    if (field.type === 'email') return 'email';
    if (field.type === 'tel') return 'phone';
    return null;
  }

  // The user's own fields: { label: 'Notice period, Joining time', answer: '30 days' }.
  // Commas separate alternative names. The form's label must contain every word of one
  // name, and may otherwise only contain filler: "Notice period" fits "What is your
  // notice period (in days)?" but not "Is your notice period negotiable?".
  function findCustomField(field, customFields) {
    if (OTHER_SECTION.test(normalize(field.section))) return null;

    const label = normalize(field.label);
    const texts = label ? [label] : [field.name, field.id, field.placeholder].map(normalize);

    let best = null;
    let bestLength = 0;
    for (const custom of customFields) {
      const names = namesOf(custom.label);
      const allowed = new Set([...CUSTOM_FILLER, ...names.flat()]);

      for (const text of texts) {
        const words = stemmed(text);
        if (!words.every(word => allowed.has(word))) continue;

        for (const name of names) {
          if (name.length <= bestLength || !name.every(word => words.includes(word))) continue;
          // "Do you have a notice period?" wants yes or no, not "30 days".
          const wantsYesNo = YES_NO_QUESTION.test(text) && !YES_NO_QUESTION.test(name.join(' '));
          if (wantsYesNo && custom.answer && !/^(yes|no)\b/i.test(custom.answer)) continue;
          best = custom;
          bestLength = name.length;
        }
      }
    }
    return best;
  }

  // All names a custom field answers to, each as a list of words.
  function namesOf(customLabel) {
    const own = customLabel
      .split(',')
      .map(name => stemmed(normalize(name)))
      // "Your details" says nothing specific and would match far too much.
      .filter(name => name.some(word => !CUSTOM_FILLER.has(word)));

    const sameWords = (a, b) => a.length === b.length && a.every(word => b.includes(word));
    const known = SYNONYMS.filter(group => group.some(name => own.some(mine => sameWords(mine, name))));
    return [...own, ...known.flat()];
  }

  // True if both custom fields would answer the same question.
  function isSameQuestion(labelA, labelB) {
    const names = new Set(namesOf(labelA).map(name => name.join(' ')));
    return namesOf(labelB).some(name => names.has(name.join(' ')));
  }

  function customValue(custom, field) {
    // Multiple choices are saved one per line, which single-line boxes would run together.
    const keepsLines = field.type === 'textarea' || field.type === 'checkboxes';
    const answer = keepsLines ? custom.answer.trim() : custom.answer.trim().replace(/\s*\n\s*/g, ', ');
    if (field.type === 'url') return withScheme(answer);
    if (field.type !== 'number') return answer;

    // Only drop the unit if the form asks for the same one: "30 days" may become 30
    // for "Notice period (days)", but "12 LPA" must not become 12 rupees.
    const [, number, unit] = answer.match(/^(\d+(?:\.\d+)?)\s*(\p{L}+)$/u) || [];
    const labelWords = stemmed(normalize(field.label));
    return number && labelWords.includes(stemmed(unit.toLowerCase())[0]) ? number : answer;
  }

  // True for consent, privacy and legal questions, which JobFlow leaves to the user.
  function isConsent(field) {
    if (!TYPES_WITH_OPTIONS.includes(field.type)) return false;
    const question = [field.label, field.section, field.name, field.id].map(normalize);
    return question.some(text => CONSENT.test(text) || CONSENT_TOPIC.test(text)) ||
      (field.options || []).some(text => CONSENT.test(normalize(text)));
  }

  // What to put in a field, given the user's data (My Data or a template).
  // Returns { name, value, isCustom }, or null if nothing fits.
  // place is the full location, for city and location fields.
  // value is '' when the field was recognised but there's no saved answer.
  function resolve(field, data) {
    if (isConsent(field)) return null;
    const customFields = data?.customFields || [];

    const answered = findCustomField(field, customFields.filter(custom => custom.answer));
    if (answered) return { name: answered.label, value: customValue(answered, field), isCustom: true };

    const key = matchField(field);
    if (key) {
      const match = { name: KEY_NAMES[key], value: valueFor(key, data, field.type), isCustom: false };
      if (key === 'city' || key === 'location') match.place = valueFor('location', data);
      return match;
    }

    const unanswered = findCustomField(field, customFields.filter(custom => !custom.answer));
    return unanswered && { name: unanswered.label, value: '', isCustom: true };
  }

  // Data that shouldn't be kept in unencrypted storage: Aadhaar, PAN, cards, passwords.
  function isSensitive(label, answer) {
    return /\b(a{1,2}dh?a{1,2}r|pan|(credit|debit|bank|atm) card|card number|cvv|cvc|password|passcode|otp|(upi|atm) pin|account number|passport|ssn|social security)\b/.test(normalize(label)) ||
      /(?<![\d+])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)/.test(answer) || // Aadhaar
      /\b[A-Z]{5}\d{4}[A-Z]\b/i.test(answer) || // PAN
      /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/.test(answer); // payment card
  }

  // type="url" rejects addresses without a scheme.
  function withScheme(link) {
    return /^[^\s:/]+\.[^\s]+$/.test(link) ? `https://${link}` : link;
  }

  // The text to put in the field, or '' if the profile has nothing for it.
  function valueFor(key, profile, fieldType) {
    const get = name => String(profile?.[name] || '').trim();
    const nameParts = get('fullName').split(/\s+/);
    const places = get('location').split(',').map(place => place.trim()).filter(Boolean);

    switch (key) {
      case 'firstName':
        return nameParts[0];
      case 'lastName':
        return nameParts.slice(1).join(' ');
      case 'city':
        return places[0] || '';
      case 'country':
        // "Mumbai" alone doesn't tell us the country.
        return places.length > 1 ? places[places.length - 1] : '';
      case 'linkedin':
      case 'github':
        return fieldType === 'url' ? withScheme(get(key)) : get(key);
      case 'yearsExperience': {
        const years = get(key);
        return fieldType === 'number' ? (years.match(/\d+(\.\d+)?/) || [''])[0] : years;
      }
      default:
        return get(key);
    }
  }

  return { normalize, matchField, valueFor, resolve, isConsent, isSameQuestion, isSensitive };
})();
