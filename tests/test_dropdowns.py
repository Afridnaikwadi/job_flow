import json

from conftest import PROFILE
from playwright.sync_api import expect
from test_custom_fields import row
from test_extension import detect, fill, outcome


def open_dropdowns(jobflow, answers):
    fields = [{"label": label, "answer": answer} for label, answer in answers.items()]
    jobflow.store(userProfile={**PROFILE, "customFields": fields})
    page = jobflow.open_page("dropdowns.html")
    page.wait_for_selector("#notice", timeout=15000)
    popup = jobflow.open_popup(page)
    detect(popup)
    return page, popup


def fill_dropdowns(popup, timeout):
    popup.click("#fill-btn")
    # Not the button text: it only changes a moment after the click.
    expect(popup.locator("#fill-status")).to_contain_text("illed", timeout=timeout)


def state(page):
    return json.loads(page.locator("#state").inner_text() or "{}")


def test_picks_only_matching_options(jobflow):
    page, popup = open_dropdowns(jobflow, {"Gender": "Female", "Notice period": "30 days"})
    fill_dropdowns(popup, timeout=10000)
    expect(popup.locator("#fill-status")).to_contain_text("Filled 3 of 6")
    # What the form would submit, not just what it shows
    assert state(page) == {
        "country": "id-India +91",
        "city": "id-Pune, Maharashtra, India",
        "gender": "id-Female",
    }
    assert outcome(popup, "Country of residence") == "Left alone: already has an answer"
    assert outcome(popup, "Notice period") == "No matching option in the list"
    assert page.locator("[aria-expanded=true]").count() == 0  # no menu left open
    assert page.input_value("#notice") == ""  # no search text left behind

    # Chosen dropdowns are still listed, and choices still belong to the right question.
    detect(popup)
    expect(popup.locator(".field-item")).to_have_count(6)
    visa = row(popup, "Will you require visa sponsorship?")
    visa.get_by_text("+ Add").click()
    expect(visa.locator(".answer-option option")).to_have_text(["Choose your answer", "Yes", "No"])
    assert popup.errors == []


def test_add_offers_the_forms_own_choices(jobflow):
    page, popup = open_dropdowns(jobflow, {"Gender": "Female"})
    visa = row(popup, "Will you require visa sponsorship?")
    visa.get_by_text("+ Add").click()
    choices = visa.locator(".answer-option")
    expect(choices.locator("option")).to_have_text(["Choose your answer", "Yes", "No"])
    choices.select_option("No")
    visa.get_by_text("Save answer").click()
    expect(visa.locator(".field-type")).to_contain_text("matches")
    assert "visa" not in state(page)  # reading the choices must not pick one
    fill_dropdowns(popup, timeout=10000)
    assert state(page)["visa"] == "id-No"


def test_add_offers_choices_of_a_standard_dropdown(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("custom.html"))
    detect(popup)
    relocate = row(popup, "Are you willing to relocate?")
    relocate.get_by_text("+ Add").click()
    relocate.locator(".answer-option").select_option("Yes")
    relocate.get_by_text("Save answer").click()
    expect(popup.locator("#fill-status")).to_contain_text("Saved")
    assert jobflow.stored("userProfile")["customFields"] == [{"label": "Are you willing to relocate?", "answer": "Yes"}]


def test_works_while_the_page_has_no_focus(jobflow):
    """The real popup takes the focus away from the page."""
    page, popup = open_dropdowns(jobflow, {"Gender": "Female"})
    for target in (page, popup):
        jobflow.context.new_cdp_session(target).send("Emulation.setFocusEmulationEnabled", {"enabled": False})
    popup.bring_to_front()
    assert page.evaluate("document.hasFocus()") is False
    fill_dropdowns(popup, timeout=20000)
    assert state(page)["country"] == "id-India +91"
    assert state(page)["gender"] == "id-Female"
