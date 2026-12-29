import json

from conftest import PROFILE
from playwright.sync_api import expect


def detect(popup):
    popup.click("#detect-btn")
    expect(popup.locator("#fill-status")).to_have_class("status show success")


def fill(popup):
    popup.click("#fill-btn")
    expect(popup.locator("#fill-status")).to_contain_text("illed")
    return popup.locator("#fill-status").inner_text()


def outcome(popup, label):
    row = popup.locator(".field-item", has=popup.get_by_text(label, exact=True))
    return row.locator(".field-type").inner_text()


def test_fills_the_right_fields_and_nothing_else(jobflow):
    page = jobflow.open_page("form.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    status = fill(popup)

    values = page.evaluate(
        "Object.fromEntries([...document.querySelectorAll('input, select, textarea')].map(f => [f.id || f.name, f.value]))"
    )
    assert values == {
        "first": "Asha",
        "last": "Rao Patel",
        "who": "Asha Rao Patel",
        "email": "asha@example.test",
        "phone": "+91 90000 00000",
        "notype": "Pune, India",
        "li": "https://linkedin.com/in/asha",
        "gh": "",
        "yrs": "3",
        "country": "IN",
        "city": "",
        # Must stay untouched
        "company": "",
        "user": "",
        "about": "",
        "descexp": "",
        "pyexp": "",
        "addr": "",
        "combo": "",
        "refmail": "",
        "ro": "",
        "trap": "",
        "hiddenmail": "",
        "kept": "already@there.test",
        "keptsel": "Canada",
    }
    assert status.startswith("Filled 9 of 21 fields")
    assert outcome(popup, "First Name *") == "✓ Filled"
    assert outcome(popup, "GitHub URL") == "Nothing saved for this in your data"
    assert outcome(popup, "City") == "No matching option in the list"
    assert outcome(popup, "Location") == "Please choose this one yourself"
    assert outcome(popup, "Email (contact)") == "Left alone: already has an answer"
    assert popup.errors == []


def test_react_receives_the_values(jobflow):
    page = jobflow.open_page("react.html")
    page.wait_for_selector("#name")
    popup = jobflow.open_popup(page)
    detect(popup)
    assert fill(popup).startswith("Filled 3 of 3")
    assert json.loads(page.locator("#state").inner_text()) == {
        "name": "Asha Rao Patel",
        "email": "asha@example.test",
        "country": "IN",
    }


def test_fills_cross_origin_frame_but_not_tracking_frame(jobflow):
    page = jobflow.open_page("embedded.html")
    frames = page.frames[1:]
    for frame in frames:
        frame.wait_for_selector("#x", state="attached")
    popup = jobflow.open_popup(page)
    detect(popup)
    assert fill(popup).startswith("Filled 1 of 1")
    assert page.frame_locator("#form").locator("#x").input_value() == "asha@example.test"
    assert page.frame_locator("#tracker").locator("#x").input_value() == ""


def test_page_labels_and_template_names_are_not_html(jobflow):
    jobflow.store(templates=[{"name": '<b id="injected">x</b>', "type": "general", "data": PROFILE}])
    popup = jobflow.open_popup(jobflow.open_page("injection.html"))
    detect(popup)
    popup.click("[data-tab=templates]")
    expect(popup.locator(".template-name")).to_have_text('<b id="injected">x</b>')
    assert popup.locator("#injected").count() == 0


def test_template_lifecycle(jobflow):
    page = jobflow.open_page("injection.html")
    popup = jobflow.open_popup(page)
    popup.click("[data-tab=templates]")
    popup.fill("#template-name", "Backend jobs")
    popup.click("#create-template-btn")
    expect(popup.locator("#profile-status")).to_contain_text("created")
    popup.click("[data-tab=templates]")
    expect(popup.locator(".template-item")).to_have_count(1)

    # A new popup lists it straight away, and it keeps its own copy of the data.
    jobflow.store(userProfile={**PROFILE, "email": "new@example.test"})
    popup = jobflow.open_popup(page)
    popup.select_option("#template-select", "0")
    detect(popup)
    fill(popup)
    assert page.input_value("#x") == "asha@example.test"

    popup.click("[data-tab=templates]")
    popup.once("dialog", lambda dialog: dialog.accept())
    popup.click(".template-delete")
    expect(popup.locator(".template-item")).to_have_count(0)
    assert jobflow.stored("templates") == []
    popup.click("[data-tab=fill]")
    expect(popup.locator("#template-select")).to_have_value("profile")
    assert popup.errors == []


def test_profile_is_saved_and_used(jobflow):
    jobflow.store(userProfile={})
    page = jobflow.open_page("injection.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    popup.click("#fill-btn")
    expect(popup.locator("#fill-status")).to_have_text("Save your details in My Data first")

    popup.click("[data-tab=profile]")
    popup.fill("#email", "typed@example.test")
    popup.click("#save-profile-btn")
    expect(popup.locator("#profile-status")).to_have_text("My Data saved")
    popup.click("[data-tab=fill]")
    fill(popup)
    assert page.input_value("#x") == "typed@example.test"


def test_page_without_form(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("empty.html"))
    popup.click("#detect-btn")
    expect(popup.locator("#form-fields")).to_have_text("No form fields found on this page")
    popup.click("#fill-btn")
    expect(popup.locator("#fill-status")).to_have_text("Please detect fields first")


def test_page_that_cannot_be_read(jobflow):
    page = jobflow.context.new_page()
    page.goto("chrome://version/")
    popup = jobflow.open_popup(page)
    popup.click("#detect-btn")
    expect(popup.locator("#fill-status")).to_contain_text("can't read this page")


def test_page_reloaded_after_detect(jobflow):
    page = jobflow.open_page("injection.html")
    popup = jobflow.open_popup(page)
    detect(popup)
    page.reload()
    popup.click("#fill-btn")
    expect(popup.locator(".field-type")).to_have_text("The page changed. Detect fields again")
    expect(popup.locator("#fill-status")).to_contain_text("Nothing was filled")


def test_background_answers_settings_request(jobflow):
    popup = jobflow.open_popup(jobflow.open_page("empty.html"))
    settings = popup.evaluate("chrome.runtime.sendMessage({ action: 'getSettings' })")
    assert settings == {"autoDetect": True, "smartMatching": True}
