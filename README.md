# 🚀 JobFlow - Smart Job Application Form Filler

A Chrome extension that auto-fills job application forms with your profile data. Built for personal use first, scalable to a product.

## Features

### Phase 1 (MVP) ✅
- **Form Detection**: Automatically detect all input fields on any webpage
- **Profile Management**: Store your basic info (name, email, phone, etc.)
- **Template System**: Create multiple templates for different job types
- **Smart Matching**: Automatically match profile data to form fields
- **No API Required**: Works entirely offline with Chrome's local storage

### Phase 2 (Coming Soon) 🔜
- **AI Field Detection**: Use Claude API to understand field context
- **Cover Letter Generation**: AI-powered cover letter suggestions
- **Experience Mapping**: Automatically extract relevant experience for roles
- **Multi-Language Support**: Auto-detect and fill forms in different languages

## Installation

### For Development
1. Clone this repository
   ```bash
   git clone <your-repo>
   cd jobflow
   ```

2. Load extension in Chrome:
   - Open `chrome://extensions/`
   - Enable **Developer mode** (top right)
   - Click **Load unpacked**
   - Select the `jobflow` folder

3. Test it on job application sites:
   - LinkedIn Jobs
   - Indeed
   - Glassdoor
   - Company career pages

### For Distribution
Run `python build.py` to make the ZIP in `dist/`, then follow `store/publishing-steps.md`.

## Project Structure

```
jobflow/
├── manifest.json          # Extension configuration
├── popup.html            # UI for popup
├── popup.js              # Popup logic
├── matcher.js            # Decides which profile value fits a field
├── content.js            # Form detection & filling, added to a page when you click Detect
├── background.js         # Service worker
├── tests/                # Automated tests and sample forms
├── icons/                # Toolbar and store icons
├── store/                # Chrome Web Store text, images and privacy policy
├── build.py              # Makes the ZIP for the Chrome Web Store
└── README.md             # This file
```

## Usage

### Step 1: Save Your Details
1. Click the JobFlow icon and open the **My Data** tab
2. Fill in your information. Write your location as "City, Country"
3. Under **Your own fields**, click **+ Add field** for anything else forms ask you, such as "Notice period" and "30 days"
4. Click **Save**

JobFlow already knows common alternatives, such as "Expected CTC" and "Salary expectation". You can add your own, separated by commas: `Willing to relocate, Open to relocation`.

Saved data is not encrypted, so don't store Aadhaar, PAN, card or password details. JobFlow warns you if a field looks like one of these.

### Step 2: Create Templates (optional)
Use templates when different forms need different answers.
1. Go to the **Templates** tab, enter a name and choose what it's for: job, college, personal or other
2. Click **Create Template**. It starts as a copy of My Data plus common questions for that kind of form
3. Fill in the answers and click **Save**

Use **Edit** to change a template later. Changes to My Data don't change existing templates.

### Step 3: Fill a Job Application
1. Open a job application form
2. Click JobFlow icon
3. Go to **Fill Form** tab
4. Click **Detect Fields** to list the fields and what each one matches
5. Under **Fill using**, keep **My Data** or pick a template
6. Click **Fill Form**. The list then shows what was filled, and why anything was left alone
7. Check the answers and submit the form yourself

**New question?** Click **+ Add** beside it in the detected list, type your answer and click **Save answer**. If the question has choices, pick from the form's own. If you already answered it on the page, JobFlow picks up what you typed. Choose **Same as** if you have already saved the answer under another name, and JobFlow remembers the new name.

## How It Works

### Field Detection
1. Looks for text, email, phone, number and URL inputs, text areas, dropdowns, radio buttons, checkboxes and Yes/No buttons, including inside embedded frames
2. Skips hidden, disabled and read-only fields
3. Reads each field's label (or the question shown beside it), name, placeholder, type, autocomplete hint and section heading

### Smart Matching
Matching uses keywords, and leaves a field empty when its meaning is unclear:
- Full, first and last name. The first word of your full name is the first name, the rest is the last name
- Email, phone, LinkedIn and GitHub
- Location, city and country, taken from a location written as "City, Country"
- Total years of experience, but not years with a particular skill

**Your own fields** are checked first. A field is filled when its label contains all the words of one of your names and nothing else that changes the question. "Notice period" fills "What is your notice period (in days)?" but not "Is your notice period negotiable?".

Unless you add your own field for it, JobFlow doesn't fill fields about a company, school, reference or emergency contact. It never overwrites an existing answer, and only picks a dropdown option that matches your answer exactly. The one exception is places: "Pune, India" can match "Pune, Maharashtra, India" if there is only one such option.

**Checkboxes, radio buttons and Yes/No buttons** are filled only from your own fields, apart from location and experience questions. To choose several options, write one per line or separate them with commas. A single checkbox is ticked only if your saved answer is "Yes", and JobFlow never unticks anything.

**Consent, privacy and legal questions** are always left for you, even if you saved an answer. JobFlow recognises them by their wording, so check these boxes before you submit.

**Phase 2 Improvement**: Will use Claude AI API for context-aware matching

## Development Roadmap

### Phase 1: MVP (Current) ✅
- [x] Form field detection
- [x] Profile storage
- [x] Template system
- [x] Basic auto-fill

### Phase 2: AI Integration
- [ ] Claude API integration for smart field detection
- [ ] Cover letter generation
- [ ] Experience extraction & mapping
- [ ] Field classification (required, optional, etc.)

### Phase 3: Enhanced Features
- [ ] Multiple profile support
- [ ] Form pre-filling from job description
- [ ] Analytics dashboard
- [ ] Sync across devices (Firebase)
- [ ] Browser sync (Chrome Sync API)

### Phase 4: Monetization
- [ ] Freemium model
- [ ] Premium AI features
- [ ] Chrome Web Store listing
- [ ] Documentation & marketing

## Debugging

Open the extension's popup and console to see:
- Detected form fields
- Fill operations
- Storage access

### Browser Console
Click **Detect Fields** once, open the page's DevTools console, and switch the context menu from `top` to **JobFlow**:
```javascript
JobFlow.detectFields()

// Use the keys returned by detectFields()
JobFlow.fillFields({ field_0: "john@example.com" })
```

## Tests

The tests load the extension into a separate Chromium and fill the sample forms in `tests/pages`. The React and dropdown tests need internet access.

```bash
pip install pytest playwright
python -m playwright install chromium
python -m pytest tests
```

## API Integration (Phase 2)

When adding Claude API for AI field detection:

```javascript
// Example: Get field suggestions from Claude
const response = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": CLAUDE_API_KEY
  },
  body: JSON.stringify({
    model: "claude-opus",
    max_tokens: 1000,
    system: "You are a form field analyzer. Given form fields, suggest which profile fields match.",
    messages: [
      {
        role: "user",
        content: `Analyze these form fields and match with profile data:\n${JSON.stringify(formFields)}`
      }
    ]
  })
});
```

## Privacy & Security

- ✅ **Local Storage Only**: Your data is stored in Chrome's local storage on this computer. It is not encrypted
- ✅ **No Server Sync**: JobFlow never sends your data anywhere. Forms you fill can read what is in them
- ✅ **No Tracking**: No analytics or tracking code
- ✅ **Open Source**: Code is transparent and reviewable

- ✅ **Access Only When You Click**: JobFlow can only read a page after you click its toolbar button there. If a form is embedded from another site, it asks you to allow that site

When adding API features in Phase 2:
- Will ask for explicit permission
- Will show data being sent to Claude
- Users can disable API features in settings

## Troubleshooting

### "JobFlow can't read this page"?
- Chrome blocks extensions on its own pages, such as `chrome://` pages and the Chrome Web Store

### Fields not filling?
- After Fill Form, the list shows the reason under each field
- Common custom dropdowns are supported, but some have to be chosen by hand
- If the page changed, click **Detect Fields** again

### Templates not saving?
- Check if you have storage permission
- Clear cache and reload extension

## Contributing

This is a personal side project that may scale. If you want to contribute:
1. Test the extension on various job sites
2. Report issues with specific forms
3. Suggest matching improvements
4. Help with UI/UX improvements

## License

MIT License - Feel free to use, modify, and distribute

## Contact

Built by Afridi (Data Engineer)
- LinkedIn: [Your Profile]
- GitHub: [Your Profile]

---

**Next Step**: Deploy Phase 2 with Claude API for smart field detection! 🚀
