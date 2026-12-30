from pathlib import Path

import pytest

pytest.importorskip("streamlit")
import streamlit as st
from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).parent.parent / "streamlit_app.py")


@pytest.mark.parametrize("page", ["home", "play", "players", "levels", "results"])
def test_every_page_opens(page, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    at = AppTest.from_file(APP, default_timeout=30).run()
    at.switch_page(f"views/{page}.py").run()
    assert not at.exception


@pytest.mark.parametrize("page, field", [("players", "Name"), ("levels", "Level name")])
def test_details_open_only_on_load_or_new(page, field, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    st.cache_resource.clear()  # each case gets a fresh in-memory store
    at = AppTest.from_file(APP, default_timeout=30).run()
    at.switch_page(f"views/{page}.py").run()
    kind = page[:-1]
    shown = lambda: [t.value for t in at.text_input if t.label == field]
    assert shown() == []
    at.button(key=f"{kind}_load").click().run()
    assert shown() and shown()[0]
    at.button(key=f"{kind}_close").click().run()
    assert shown() == []
    at.button(key=f"{kind}_new").click().run()
    assert shown() == [""]
    at.text_input[[t.label for t in at.text_input].index(field)].input("Saved one")
    next(b for b in at.button if b.label == "Save").click().run()
    assert not at.exception and shown() == ["Saved one"]


def test_built_in_levels_are_read_only(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    st.cache_resource.clear()
    at = AppTest.from_file(APP, default_timeout=30).run()
    at.switch_page("views/levels.py").run()
    save = lambda: next(b for b in at.button if b.label == "Save")
    deletable = lambda: any(b.label == "Delete level" for b in at.button)

    at.button(key="level_load").click().run()
    inputs = [*at.number_input, *at.radio, *at.multiselect, *at.slider]
    assert inputs and all(w.disabled for w in inputs) and save().disabled
    assert not deletable()

    at.button(key="level_new").click().run()
    at.text_input[0].input("Mine")
    save().click().run()
    inputs = [*at.number_input, *at.radio, *at.multiselect, *at.slider]
    assert not at.exception and not any(w.disabled for w in inputs)
    assert not save().disabled and deletable()
