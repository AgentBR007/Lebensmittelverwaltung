import pytest

from app.gtin import is_valid_barcode, normalize_barcode


@pytest.mark.parametrize(
    "code",
    ["3017624010701", "4006381333931", "96385074", "036000291452", "5901234123457", "4006 381-333931"],
)
def test_valid_barcodes(code):
    assert is_valid_barcode(code)


@pytest.mark.parametrize("code", ["3017624010702", "123", "abcdefghijklm", "", "40063813339311"])
def test_invalid_barcodes(code):
    assert not is_valid_barcode(code)


def test_normalize():
    assert normalize_barcode(" 4006 381-333931 ") == "4006381333931"
