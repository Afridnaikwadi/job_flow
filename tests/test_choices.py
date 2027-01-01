import pytest
from conftest import PROFILE
from playwright.sync_api import expect
from test_custom_fields import row
from test_extension import detect, fill, outcome

ANSWERS = {
    "Are you legally authorized to work in India?": "Yes",
    "Which languages do you speak": "English (ENG)\nHindi, or Urdu",
    "Skills": "Python, SQL, Spark",
    "Are you open to relocation": "No",
    "Gender": "Female",
    "Preferred work mode": "Hybrid",
    "I am open to remote work": "Yes",
    "I can work night shifts": "No",
    "Do you have a passport": "Yes",
    "Ready to send": "Yes",
    "Relocate": "Yes",
    "I own a laptop": "Yes",
    "Shift": "Night",
    "How did you hear about us": "Newsletter",
    # Saved by hand, but still the user's own decision every time
    "I agree to the terms and conditions": "Yes",
    "May we process your application data": "Yes, I consent",
    "Please review our Candidate Privacy Policy Acknowledge/Confirm": "Yes",
}

CHOSEN = """() => [...document.querySelectorAll('input, button')]
  .filter(e => e.checked || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true')
  .map(e => (e.labels && e.labels[0] ? e.labels[0] : e).textContent.trim())"""


def custom(answers):
    return [{"label": label, "answer": answer} for label, answer in answers.items()]


def test_picks_saved_answers_and_never_consents(jobflow):
    jobflow.store(userProfile={**PROFILE, "customFields": custom(ANSWERS)})
    page = jobflow.open_page("choices.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    status = fill(popup)
    assert page.evaluate(CHOSEN) == [
        "Yes",  # authorized to work
        "English (ENG)",
        "Hindi, or Urdu",
        "Python",
        "SQL",
        "No",  # relocation
        "Female",
        "Hybrid",
        "I am open to remote work",
        "No",  # passport: the page's own answer is kept
        "Night",
        "Newsletter",
    ]
    assert status.startswith("Filled 9 of 15")
    assert page.evaluate("window.submitted") is False
    assert outcome(popup, "I can work night shifts") == "Left unticked, as you answered No"
    assert outcome(popup, "Do you have a passport?") == "Left alone: already has an answer"
    for label in ("May we process your application data?", "I agree to the terms and conditions"):
        assert "your decision, never filled" in outcome(popup, label)
        expect(row(popup, label).get_by_text("+ Add")).to_have_count(0)
    assert popup.errors == []


def test_nothing_is_chosen_without_saved_answers(jobflow):
    page = jobflow.open_page("choices.html")
    before = page.evaluate(CHOSEN)
    popup = jobflow.open_popup(page)
    detect(popup)
    popup.click("#fill-btn")
    expect(popup.locator("#fill-status")).to_contain_text("Nothing was filled")
    assert page.evaluate(CHOSEN) == before == ["No"]


def test_add_answers_from_the_form(jobflow):
    page = jobflow.open_page("choices.html")
    popup = jobflow.open_popup(page)
    detect(popup)

    languages = row(popup, "Which languages do you speak?")
    languages.get_by_text("+ Add").click()
    languages.get_by_text("Save answer").click()
    expect(popup.locator("#fill-status")).to_have_text("Add an answer first")
    languages.get_by_label("Hindi, or Urdu").check()
    languages.get_by_label("French").check()
    languages.get_by_text("Save answer").click()
    expect(languages.locator(".field-type")).to_contain_text("matches")

    relocation = row(popup, "Are you open to relocation?")
    relocation.get_by_text("+ Add").click()
    relocation.locator(".answer-option").select_option("Yes")
    relocation.get_by_text("Save answer").click()
    expect(relocation.locator(".field-type")).to_contain_text("matches")

    fill(popup)
    assert page.evaluate(CHOSEN) == ["Hindi, or Urdu", "French", "Yes", "No"]
    assert popup.errors == []


@pytest.mark.parametrize(
    "label,consent",
    [
        ("Are you legally authorized to work in India?", False),
        ("Are you subject to any employment agreements?", False),
        ("Do you now or will you require sponsorship?", False),
        ("I have read the Privacy Notice", True),
        ("Do you provide your consent for background verification?", True),
        ("I certify that my answers are true", True),
        ("Yes, you can contact me about future jobs", True),
    ],
)
def test_consent_wording(jobflow, label, consent):
    popup = jobflow.context.new_page()
    popup.goto(jobflow.extension_url + "/popup.html")
    for field_type in ("choice", "checkbox", "select", "dropdown"):
        field = {"type": field_type, "label": label, "section": "", "name": "", "id": "", "options": []}
        assert popup.evaluate("f => JobFlowMatcher.isConsent(f)", field) is consent
