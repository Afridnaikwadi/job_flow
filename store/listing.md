# Chrome Web Store listing

Copy each part into the matching box in the Developer Dashboard.

## Store Listing tab

**Title** (comes from the manifest): JobFlow - Smart Form Filler

**Category:** Tools

**Language:** English

**Description:**

> Stop typing the same details into every job application.
>
> Save your details once, then let JobFlow fill them into job applications and other web forms. Your details stay on your computer.
>
> HOW IT WORKS
> 1. Save your details in JobFlow.
> 2. Open a form, click JobFlow and choose Detect Fields.
> 3. Click Fill Form, check the answers, and submit the form yourself.
>
> FEATURES
> • Fills name, email, phone, location, links and experience
> • Your own fields, such as notice period, expected salary or current company
> • Click + Add to save a new question straight from a form
> • Templates with different answers for jobs, college and other forms
> • Works with dropdowns, checkboxes, radio buttons and Yes/No buttons
> • Shows what was filled, and why anything was left alone
>
> CAREFUL WITH YOUR ANSWERS
> JobFlow leaves a field empty when the question is unclear. It never replaces an answer already in the form, and it never submits a form for you. Consent, privacy and legal questions are left for you to decide.
>
> PRIVATE
> No account, no server and no tracking. JobFlow reads a page only when you open it there and click Detect Fields.
>
> GOOD TO KNOW
> JobFlow does not fill file uploads or chat-style questions. Some websites use fields it cannot fill. Saved details are not encrypted, so do not store passwords, card details or ID numbers.

**Images:**
- Store icon: `icons/icon128.png`
- Screenshots: `screenshot-1-fill.png`, `screenshot-2-add.png`, `screenshot-3-your-data.png`
- Small promo tile: `promo-tile-440x280.png`

## Privacy tab

**Single purpose:**

> JobFlow fills web forms with details the user has saved, when the user asks it to.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Saves the user's details, custom answers and templates locally on their computer. |
| `activeTab` | Gives access to the current page only after the user clicks the JobFlow button, so it can find and fill the form there. |
| `scripting` | Runs the bundled script that reads the form's fields and fills them when the user clicks Detect Fields or Fill Form. |
| Host permissions (optional) | Not requested at install. Some companies embed an application form from another website. When the user clicks Allow, JobFlow requests access to that one website so it can fill the embedded form. |

**Remote code:** No, I am not using remote code.

**Data usage:** JobFlow handles these on the user's computer and does not send them to the developer. The cautious choice is to tick them:
- Personally identifiable information
- Website content

Then tick the certification statements after reading them. All three match how JobFlow works: data is not sold, is used only for filling forms, and is not used for credit decisions.

**Privacy policy URL:** https://afridnaikwadi.github.io/job_flow/store/privacy-policy.html
