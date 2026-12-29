import pytest
from conftest import PROFILE

LABELS = {
    "Full Name *": "fullName",
    "Name": "fullName",
    "First and last name": "fullName",
    "First Name": "firstName",
    "job_application[first_name]": "firstName",
    "Given name(s)": "firstName",
    "lastName": "lastName",
    "Surname": "lastName",
    "E-mail address": "email",
    "Confirm email": "email",
    "Mobile number": "phone",
    "Phone": "phone",
    "Current location": "location",
    "What city do you live in?": "city",
    "Country of residence": "country",
    "LinkedIn Profile URL": "linkedin",
    "github_url": "github",
    "Years of experience": "yearsExperience",
    "How many years of work experience do you have?": "yearsExperience",
    # Must never be filled
    "Company name": None,
    "Current employer": None,
    "Username": None,
    "Preferred name": None,
    "School name": None,
    "Reference phone": None,
    "Emergency contact name": None,
    "Phone extension": None,
    "Country code": None,
    "City of birth": None,
    "Years of Python experience": None,
    "Describe your experience": None,
    "Are you willing to move to another city?": None,
    "Have you used GitHub Actions?": None,
    # Not recognised at all
    "Tell us about yourself": None,
    "Which hotel did you like?": None,
    "Expected salary": None,
}


@pytest.fixture(scope="module")
def popup(context, worker):
    page = context.new_page()
    page.goto("chrome-extension://" + worker.url.split("/")[2] + "/popup.html")
    yield page
    page.close()


def match(popup, **field):
    defaults = dict(label="", name="", id="", placeholder="", autocomplete="", section="", type="text")
    return popup.evaluate("field => JobFlowMatcher.matchField(field)", {**defaults, **field})


@pytest.mark.parametrize("label,expected", LABELS.items())
def test_label(popup, label, expected):
    assert match(popup, label=label) == expected


@pytest.mark.parametrize(
    "field,expected",
    [
        (dict(label="How many years of Java experience?", name="years_experience"), None),
        (dict(label="Name", name="company"), None),
        (dict(label="Email", section="References"), None),
        (dict(label="Nombre", name="first_name"), "firstName"),
        (dict(label="Vorname", autocomplete="section-a given-name"), "firstName"),
        (dict(label="Code", autocomplete="tel-country-code", type="tel"), None),
        (dict(type="email", placeholder="you@company.com"), "email"),
        (dict(type="tel"), "phone"),
        (dict(label="LinkedIn summary", type="textarea"), None),
    ],
)
def test_field(popup, field, expected):
    assert match(popup, **field) == expected


@pytest.mark.parametrize(
    "key,profile,field_type,expected",
    [
        ("firstName", PROFILE, "text", "Asha"),
        ("lastName", PROFILE, "text", "Rao Patel"),
        ("lastName", {"fullName": "Asha"}, "text", ""),
        ("city", PROFILE, "text", "Pune"),
        ("country", PROFILE, "text", "India"),
        ("country", {"location": "Mumbai"}, "text", ""),
        ("linkedin", PROFILE, "url", "https://linkedin.com/in/asha"),
        ("linkedin", PROFILE, "text", "linkedin.com/in/asha"),
        ("yearsExperience", PROFILE, "number", "3"),
        ("yearsExperience", PROFILE, "text", "3 years"),
        ("email", {}, "text", ""),
    ],
)
def test_value(popup, key, profile, field_type, expected):
    assert popup.evaluate("a => JobFlowMatcher.valueFor(...a)", [key, profile, field_type]) == expected


@pytest.mark.parametrize(
    "name,label,matches",
    [
        ("Notice period", "What is your notice period?", True),
        ("Notice period", "Notice Period (in days) *", True),
        ("Notice period", "Joining time", True),
        ("Notice period", "What is your official notice period?*", True),
        ("Notice period", "Is your notice period negotiable?", False),
        ("Notice period", "Do you have a notice period?", False),
        ("Expected CTC", "Salary expectations", True),
        ("Expected CTC", "Current CTC", False),
        ("CTC", "Expected CTC", False),
        ("Current company", "Current employer name", True),
        ("Current company", "Company", False),
        ("Current company", "Why are you leaving your current company?", False),
        ("Company", "Company address", False),
        ("Skills", "Key Skill", True),
        ("Gender", "Gender Identity (Select one)*", True),
        ("Skills", "Rate your Python skills", False),
        ("College", "University", False),
        ("Graduation year", "Year of passing", True),
        ("Pincode", "PIN Code", True),
        ("Address", "Permanent address", False),
        ("Favourite colour, Best colour", "Best colour", True),
        ("Your details", "Details", False),
    ],
)
def test_custom_name(popup, name, label, matches):
    field = dict(label=label, name="", id="", placeholder="", autocomplete="", section="", type="text")
    data = {"customFields": [{"label": name, "answer": "answer"}]}
    match = popup.evaluate("a => JobFlowMatcher.resolve(...a)", [field, data])
    assert bool(match and match["isCustom"]) == matches


@pytest.mark.parametrize(
    "label,answer,sensitive",
    [
        ("Adhar card", "", True),
        ("Aadhaar", "", True),
        ("PAN Number", "", True),
        ("Password", "", True),
        ("Tax ID", "ABCDE1234F", True),
        ("Other", "4111 1111 1111 1111", True),
        ("Alternate phone", "+919000000000", False),
        ("Pincode", "411001", False),
        ("Company", "Panasonic", False),
    ],
)
def test_sensitive(popup, label, answer, sensitive):
    assert popup.evaluate("a => JobFlowMatcher.isSensitive(...a)", [label, answer]) == sensitive
