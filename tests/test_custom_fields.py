from conftest import PROFILE
from playwright.sync_api import expect
from test_extension import detect, fill, outcome

ANSWERS = [
    {"label": "Notice period", "answer": "30 days"},
    {"label": "Expected CTC", "answer": "12 LPA"},
    {"label": "Why do you want this job", "answer": "I enjoy building data pipelines."},
    {"label": "Relocate", "answer": "Yes"},
    {"label": "Current company", "answer": "ABC Pvt Ltd"},
]


def row(popup, label):
    return popup.locator(".field-item", has=popup.get_by_text(label, exact=True))


def values(page):
    return page.evaluate(
        "Object.fromEntries([...document.querySelectorAll('input, select, textarea')].map(f => [f.id, f.value]))"
    )


def test_custom_answers_go_only_where_they_fit(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": ANSWERS})
    page = jobflow.open_page("custom.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    fill(popup)
    assert values(page) == {
        "email": "asha@example.test",
        "notice": "30",
        "negotiable": "",
        "salary": "12 LPA",
        "salarynum": "",  # "12" would mean 12 rupees
        "why": "I enjoy building data pipelines.",
        "short": "",
        "relocate": "1",
        "co1": "ABC Pvt Ltd",
        "co2": "",  # a repeated row is about a different company
        "shift": "",
        "langs": "",
        "refco": "",
    }
    assert outcome(popup, "Expected CTC (in rupees)") == "The page did not accept this. Enter it yourself"
    assert outcome(popup, "Tell us why do you want this job") == "Your answer is too long for this box"
    assert popup.errors == []


def test_add_edit_and_remove_custom_field(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("custom.html"))
    popup.click("[data-tab=profile]")
    popup.click("#add-field-btn")
    popup.fill(".custom-answer", "30 days")
    popup.click("#save-profile-btn")
    expect(popup.locator("#profile-status")).to_have_text("Give every answer a field name")
    popup.fill(".custom-label", "Notice period")
    popup.click("#save-profile-btn")
    expect(popup.locator("#profile-status")).to_have_text("My Data saved")
    assert jobflow.stored("userProfile")["customFields"] == [{"label": "Notice period", "answer": "30 days"}]

    popup.reload()
    popup.click("[data-tab=profile]")
    expect(popup.locator(".custom-answer")).to_have_value("30 days")
    popup.fill(".custom-answer", "60 days")
    popup.click("#save-profile-btn")
    expect(popup.locator("#profile-status")).to_have_text("My Data saved")
    assert jobflow.stored("userProfile")["customFields"][0]["answer"] == "60 days"

    popup.click(".custom-field button")
    popup.click("#save-profile-btn")
    expect(popup.locator(".custom-field")).to_have_count(0)
    popup.wait_for_function(
        "async () => (await chrome.storage.local.get('userProfile')).userProfile.customFields.length === 0"
    )
    assert jobflow.stored("userProfile")["fullName"] == PROFILE["fullName"]
    assert popup.errors == []


def test_add_new_question_from_the_detected_list(jobflow):
    page = jobflow.open_page("custom.html")
    page.fill("#langs", "English, Hindi")  # typed by the user before opening JobFlow
    popup = jobflow.open_popup(page)
    detect(popup)

    shift = row(popup, "Preferred shift, day or night")
    shift.get_by_text("+ Add").click()
    shift.get_by_text("Save answer").click()
    expect(popup.locator("#fill-status")).to_have_text("Add an answer first")
    shift.locator(".custom-answer").fill("Day")
    shift.get_by_text("Save answer").click()
    expect(shift.locator(".field-type")).to_contain_text("matches Preferred shift")

    langs = row(popup, "Languages known")
    langs.get_by_text("+ Add").click()
    expect(langs.locator(".custom-answer")).to_have_value("English, Hindi")
    langs.get_by_text("Save answer").click()
    expect(langs.locator(".field-type")).to_contain_text("matches Languages known")

    fill(popup)
    assert values(page)["shift"] == "Day"
    assert jobflow.stored("userProfile")["customFields"] == [
        {"label": "Preferred shift day or night", "answer": "Day"},
        {"label": "Languages known", "answer": "English, Hindi"},
    ]
    assert popup.errors == []


def test_reuse_answer_teaches_a_new_name(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": [{"label": "Spoken tongues", "answer": "Hindi"}]})
    page = jobflow.open_page("custom.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    langs = row(popup, "Languages known")
    langs.get_by_text("+ Add").click()
    langs.locator(".answer-reuse").select_option("Spoken tongues")
    expect(langs.locator(".custom-answer")).to_be_hidden()
    expect(langs.get_by_text("Save answer")).to_be_in_viewport(ratio=1)
    langs.get_by_text("Save answer").click()
    expect(langs.locator(".field-type")).to_contain_text("matches")
    fill(popup)
    assert values(page)["langs"] == "Hindi"
    assert jobflow.stored("userProfile")["customFields"] == [
        {"label": "Spoken tongues, Languages known", "answer": "Hindi"}
    ]


def test_add_is_not_offered_where_it_would_not_work(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": ANSWERS})
    popup = jobflow.open_popup(jobflow.open_page("custom.html"))
    detect(popup)
    companies = row(popup, "Current company")
    expect(companies).to_have_count(3)
    expect(companies.get_by_text("+ Add")).to_have_count(0)


def test_template_has_its_own_answers(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": [{"label": "Notice period", "answer": "30 days"}]})
    page = jobflow.open_page("custom.html")
    popup = jobflow.open_popup(page)
    popup.click("[data-tab=templates]")
    popup.fill("#template-name", "Backend jobs")
    popup.select_option("#template-type", "job")
    popup.click("#create-template-btn")

    # Opens ready to edit, with common job questions added once each.
    expect(popup.locator("#edit-target")).to_have_value("0")
    labels = popup.locator(".custom-label").evaluate_all("inputs => inputs.map(i => i.value)")
    assert labels == ["Notice period", "Current CTC", "Expected CTC", "Current company", "Current job title", "Skills"]
    popup.locator(".custom-answer").nth(0).fill("60 days")

    # Unsaved edits can't be lost or silently ignored.
    popup.select_option("#edit-target", "profile")
    expect(popup.locator("#edit-target")).to_have_value("0")
    popup.click("#save-profile-btn")
    expect(popup.locator("#profile-status")).to_have_text("Template saved")
    assert jobflow.stored("userProfile")["customFields"][0]["answer"] == "30 days"

    popup.click("[data-tab=fill]")
    detect(popup)
    popup.select_option("#template-select", "0")
    fill(popup)
    assert values(page)["notice"] == "60"
    assert popup.errors == []


def test_answer_can_be_added_to_a_template_from_the_list(jobflow):
    template = {"name": "Job", "type": "job", "data": {**PROFILE, "customFields": [{"label": "Expected CTC", "answer": ""}]}}
    jobflow.store(templates=[template])
    popup = jobflow.open_popup(jobflow.open_page("custom.html"))
    popup.select_option("#template-select", "0")
    detect(popup)
    salary = row(popup, "Salary expectation")
    salary.get_by_text("+ Add").click()
    salary.locator(".custom-answer").fill("12 LPA")
    salary.get_by_text("Save answer").click()
    expect(popup.locator("#fill-status")).to_contain_text("Saved")
    assert jobflow.stored("templates")[0]["data"]["customFields"] == [{"label": "Expected CTC", "answer": "12 LPA"}]
    assert "customFields" not in jobflow.stored("userProfile")


def test_deleting_a_template_asks_first(jobflow):
    # "backend" is a type from version 0.2.0
    jobflow.store(templates=[{"name": n, "type": "backend", "data": PROFILE} for n in ("One", "Two")])
    popup = jobflow.open_popup(jobflow.open_page("empty.html"))
    popup.select_option("#template-select", "1")
    popup.click("[data-tab=templates]")
    popup.once("dialog", lambda dialog: dialog.dismiss())
    popup.locator(".template-delete").first.click()
    expect(popup.locator(".template-item")).to_have_count(2)
    popup.once("dialog", lambda dialog: dialog.accept())
    popup.locator(".template-delete").first.click()
    expect(popup.locator(".template-name")).to_have_text(["Two"])
    popup.click("[data-tab=fill]")
    expect(popup.locator("#template-select")).to_have_value("profile")


def test_sensitive_data_warning(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("empty.html"))
    popup.click("[data-tab=profile]")
    popup.click("#add-field-btn")
    warning = popup.locator(".custom-warning")
    expect(warning).to_be_hidden()
    popup.fill(".custom-label", "Aadhaar number")
    expect(warning).to_be_visible()
    popup.fill(".custom-label", "Notice period")
    expect(warning).to_be_hidden()
    popup.fill(".custom-answer", "2345 6789 0123")
    expect(warning).to_be_visible()


def test_question_not_linked_to_its_field(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": ANSWERS})
    page = jobflow.open_page("unlinked.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    hire = row(popup, "Why should we hire you?")
    hire.get_by_text("+ Add").click()
    hire.locator(".custom-answer").fill("I ship.")
    hire.get_by_text("Save answer").click()
    expect(hire.locator(".field-type")).to_contain_text("matches")
    fill(popup)
    assert values(page) == {
        "loc": "Pune, India",
        "notice": "30 days",
        "hire": "I ship.",
        "pair1": "",  # one text beside two fields is ambiguous
        "pair2": "",
    }
    assert "Pick a suggestion" in outcome(popup, "Current location ✱")
