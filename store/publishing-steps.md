# Publishing JobFlow

## Before you start
- [ ] Finish the login portal tests in `portal-checklist.md`
- [x] Add your name and a public contact email at the end of `privacy-policy.html`
- [ ] Make the GitHub repository public, then turn on GitHub Pages (Settings > Pages > Deploy from a branch > `main`, `/ (root)`). The page will be at https://afridnaikwadi.github.io/job_flow/store/privacy-policy.html
- [ ] Open that address in an Incognito window to check that anyone can see it

## Create the developer account
1. Go to https://chrome.google.com/webstore/devconsole and sign in.
2. Choose the Google account carefully. Google advises using an email just for publishing, and it can't be changed later.
3. Accept the agreement and pay the one-time registration fee shown there.

## Upload and submit
1. If the code has changed, run `python build.py` to make a new ZIP in `dist/`.
2. Click **Add new item** and upload the ZIP.
3. Fill in **Store Listing** and **Privacy** from `listing.md`.
4. In **Distribution**, set visibility to **Unlisted**. Only people with the link will find it.
5. Click **Submit for Review**.

Google says most reviews finish within a few days, but some take a few weeks. New developers and new extensions can take longer.

## After approval
1. Send the link to 5 to 10 people and ask for wrong answers and missed questions.
2. Fix the problems, raise `version` in `manifest.json`, build again and upload the new ZIP.
3. Change the visibility to **Public** when you're happy with the results.
