// Finds and fills form fields. The popup injects this into every frame of the
// current tab when you click Detect, so it never runs on pages you don't use it on.
(() => {
  if (globalThis.JobFlow) return; // already in this frame

  const TEXT_INPUT_TYPES = ['text', 'email', 'tel', 'number', 'url'];

  let detected = new Map(); // key -> element, from the latest detectFields()

  function isFillable(field) {
    // field.type is "text" when the attribute is missing or unknown.
    if (field.tagName === 'INPUT' && !TEXT_INPUT_TYPES.includes(field.type)) return false;
    if (field.disabled || field.readOnly) return false;
    // Hidden fields are often spam traps, or a way to harvest autofill data.
    // Custom dropdowns hide their text box once something is chosen, so check around it.
    const visiblePart = isCombobox(field) ? field.parentElement : field;
    if (!visiblePart.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const { width, height } = visiblePart.getBoundingClientRect();
    return width > 1 && height > 1;
  }

  // The text a person would see. Labels can contain dropdown options, or hidden
  // messages such as "No location found".
  function textOf(element) {
    const parts = { visible: [], all: [] };
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent.closest('select, textarea, script, style, noscript')) continue;
      parts.all.push(walker.currentNode.data);
      if (parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
        parts.visible.push(walker.currentNode.data);
      }
    }
    const clean = texts => texts.join(' ').replace(/\s+/g, ' ').trim();
    // Some labels are hidden on purpose and only meant for screen readers.
    return clean(parts.visible) || clean(parts.all);
  }

  // A custom dropdown built around a text box, e.g. react-select on Greenhouse.
  function isCombobox(field) {
    return field.tagName === 'INPUT' && field.getAttribute('role') === 'combobox';
  }

  function getType(field) {
    if (isCombobox(field)) return 'dropdown';
    return field.tagName === 'INPUT' ? field.type : field.tagName.toLowerCase();
  }

  function getLabel(field) {
    const fromLabels = Array.from(field.labels || []).map(textOf).join(' ').trim();
    if (fromLabels) return fromLabels;

    const fromAria = (field.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map(id => document.getElementById(id))
      .filter(Boolean)
      .map(textOf)
      .join(' ')
      .trim();
    return fromAria || field.getAttribute('aria-label') || getNearbyText(field);
  }

  // Many forms show the question beside the field without linking the two. Use the
  // closest text, as long as no other field shares it.
  function getNearbyText(field) {
    let box = field.parentElement;
    for (let level = 0; box && level < 6; level++, box = box.parentElement) {
      if (box.matches('form, fieldset, body')) return '';
      const others = Array.from(box.querySelectorAll('input:not([type=hidden]), textarea, select'));
      if (others.some(other => other !== field)) return '';
      const text = textOf(box);
      if (text) return text.length <= 300 ? text : '';
    }
    return '';
  }

  function getSection(field) {
    const legend = field.closest('fieldset')?.querySelector('legend');
    return legend ? textOf(legend) : '';
  }

  function detectFields() {
    detected = new Map();
    if (window.innerWidth < 50 || window.innerHeight < 50) return []; // invisible tracking frames

    return Array.from(document.querySelectorAll('input, textarea, select'))
      .filter(isFillable)
      .map((field, index) => {
        const key = `field_${index}`;
        detected.set(key, field);
        return {
          key,
          id: field.id,
          name: field.name,
          type: getType(field),
          label: getLabel(field),
          placeholder: field.placeholder || '',
          autocomplete: field.getAttribute('autocomplete') || '',
          section: getSection(field),
          answer: currentAnswer(field), // lets the user save what they already typed
          options: field.tagName === 'SELECT' ? getSelectOptions(field) : []
        };
      });
  }

  function hasAnswer(field) {
    return currentAnswer(field) !== '';
  }

  function currentAnswer(field) {
    if (field.tagName === 'SELECT') {
      return field.selectedIndex > 0 && field.value !== '' ? field.selectedOptions[0].text.trim() : '';
    }
    if (isCombobox(field)) return getChosenText(field) || field.value.trim();
    return field.value.trim();
  }

  // These dropdowns show the choice beside the text box, which itself stays empty.
  function getChosenText(combobox) {
    let box = combobox.parentElement;
    for (let level = 0; box && level < 4; level++, box = box.parentElement) {
      if (box.querySelectorAll('input:not([type=hidden]), textarea, select').length > 1) return '';
      const chosen = box.querySelector('[class*="single-value" i], [class*="singleValue"], [class*="multi-value" i], [class*="multiValue"]');
      if (chosen) return textOf(chosen);
    }
    return '';
  }

  function getSelectOptions(select) {
    return Array.from(select.options)
      .filter(option => !option.disabled && option.value !== '')
      .map(option => option.text.trim());
  }

  const simplify = text => text.replace(/\s+/g, ' ').trim().toLowerCase();

  // Finds the one option that means `value`. Anything uncertain is left to the user.
  // texts: for each option, the texts it is known by.
  // place: the full location if the question asks for one, so that "Pune, India" can
  // match "Pune, Maharashtra, India".
  function findOptionIndex(texts, value, place) {
    const exact = texts.findIndex(names => names.some(name => simplify(name) === simplify(value)));
    if (exact !== -1 || !place) return exact;

    const parts = text => simplify(text).split(',').map(part => part.trim());
    const [city, ...rest] = parts(place);
    const country = rest.pop();
    const matches = texts.flatMap(([name], index) => {
      const option = parts(name);
      const sameCountry = option.length === 1 || !country || option[option.length - 1] === country;
      return option[0] === city && sameCountry ? [index] : [];
    });
    return matches.length === 1 ? matches[0] : -1;
  }

  async function waitFor(check, timeout) {
    const end = Date.now() + timeout;
    for (;;) {
      const result = check();
      if (result || Date.now() > end) return result;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }

  function press(element, key) {
    for (const type of ['keydown', 'keyup']) {
      element.dispatchEvent(new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }));
    }
  }

  function click(element) {
    for (const type of ['mousedown', 'mouseup', 'click']) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  }

  function setText(field, text) {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Only looks in the list that belongs to this dropdown. Pages can contain others,
  // such as the country codes of a phone field.
  function getMenuOptions(combobox) {
    const listId = combobox.getAttribute('aria-controls') || combobox.getAttribute('aria-owns');
    const list = listId && document.getElementById(listId);
    if (!list) return [];
    return Array.from(list.querySelectorAll('[role="option"]'))
      .filter(option => option.getAttribute('aria-disabled') !== 'true');
  }

  // "India +91" is also known as "India".
  function getOptionNames(option) {
    const text = textOf(option);
    return [text, text.replace(/\s*\(?\+\d[\d\s-]*\)?$/, '')];
  }

  const isOpen = combobox => combobox.getAttribute('aria-expanded') === 'true';

  async function openMenu(combobox) {
    const hasOptions = () => getMenuOptions(combobox).length > 0;
    if (!isOpen(combobox)) click(combobox);
    if (await waitFor(hasOptions, 400)) return;
    // Some dropdowns ignore clicks while the popup, not the page, has the focus.
    if (!isOpen(combobox)) press(combobox, 'ArrowDown');
    await waitFor(hasOptions, 400);
  }

  async function closeMenu(combobox) {
    combobox.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await waitFor(() => !isOpen(combobox), 100);
    if (isOpen(combobox)) press(combobox, 'Escape');
  }

  async function chooseFromCombobox(combobox, value, place) {
    const findOption = () => {
      const options = getMenuOptions(combobox);
      return options[findOptionIndex(options.map(getOptionNames), value, place)];
    };

    await openMenu(combobox);
    const listedOptions = getMenuOptions(combobox).length;
    let option = findOption();
    if (!option) {
      // Long lists only load what you search for.
      setText(combobox, place ? place.split(',')[0].trim() : value);
      press(combobox, 'End');
      option = await waitFor(findOption, listedOptions ? 800 : 3000);
    }

    if (!option) {
      const foundOptions = listedOptions || getMenuOptions(combobox).length;
      setText(combobox, '');
      await closeMenu(combobox);
      return foundOptions ? 'no-matching-option' : 'needs-manual-choice';
    }

    option.click();
    const chosen = await waitFor(() => currentAnswer(combobox), 500);
    await closeMenu(combobox);
    return chosen && currentAnswer(combobox) ? 'filled' : 'rejected';
  }

  // The choices of a detected dropdown, for the popup's "+ Add".
  // Empty if the list only appears after typing.
  async function getOptions(key) {
    const field = detected.get(key);
    if (!field?.isConnected) return [];
    if (!isCombobox(field)) return getSelectOptions(field);
    await openMenu(field);
    const names = getMenuOptions(field).map(option => getOptionNames(option)[1]);
    await closeMenu(field);
    return names;
  }

  // Returns 'filled', or the reason the field was left alone.
  async function fillField(field, value, place) {
    if (!field?.isConnected) return 'missing';
    if (hasAnswer(field)) return 'already-answered';
    if (isCombobox(field)) return chooseFromCombobox(field, value, place);

    let newValue = value;
    if (field.tagName === 'SELECT') {
      const options = Array.from(field.options).filter(option => !option.disabled);
      const option = options[findOptionIndex(options.map(o => [o.text, o.value]), value, place)];
      if (!option) return 'no-matching-option';
      newValue = option.value;
    }
    // Going past the limit would get the answer cut off or refused on submit.
    if (field.maxLength > 0 && newValue.length > field.maxLength) return 'too-long';

    setText(field, newValue);
    field.dispatchEvent(new Event('change', { bubbles: true }));
    // Many forms validate when you leave a field.
    field.dispatchEvent(new FocusEvent('blur'));
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));

    // The browser or the page may refuse it, e.g. letters in a number field.
    return field.value === '' ? 'rejected' : 'filled';
  }

  // values: { [key from detectFields]: text }  ->  { [key]: outcome }
  // places: the full location, for the keys that ask for a city or location
  async function fillFields(values, places = {}) {
    const outcomes = {};
    // One at a time: opening a dropdown closes any other.
    for (const [key, value] of Object.entries(values)) {
      outcomes[key] = await fillField(detected.get(key), value, places[key]);
    }
    return outcomes;
  }

  // Other sites shown inside this page, e.g. a Greenhouse form on a company's career page.
  function getEmbeddedSites() {
    const origins = Array.from(document.querySelectorAll('iframe'))
      .filter(frame => /^https?:/.test(frame.src) && frame.checkVisibility())
      .filter(frame => frame.clientWidth >= 200 && frame.clientHeight >= 150) // room for a form
      .map(frame => new URL(frame.src).origin);
    return [...new Set(origins)].filter(origin => origin !== location.origin);
  }

  globalThis.JobFlow = { detectFields, fillFields, getOptions, getEmbeddedSites };
})();
