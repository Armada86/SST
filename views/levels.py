import streamlit as st

import ui
from sst.models import SHOOTERS, WINDOWS, Level, Rotation, Selector

store = ui.get_store()
SELECTORS = {Selector.HIGH: "High", Selector.LOW: "Low", Selector.MIX: "Mix",
             Selector.SPECIFIC: "Specific"}
ROTATIONS = {Rotation.NONE: "Still", Rotation.CLOCKWISE: "Clockwise",
             Rotation.COUNTER_CLOCKWISE: "Counter-clockwise"}
SPEEDS = {1: "0.5 s", 4: "0.75 s", 2: "1 s", 3: "2 s"}


@st.dialog("Delete level?")
def confirm_delete(name):
    st.write(f"**{name}** will be removed. Saved results stay.")
    a, b = st.columns(2)
    if a.button("Yes, delete", type="primary"):
        store.delete_level(name)
        ui.close_editor("level")
        ui.flash(f"Deleted {name}.")
        st.rerun()
    if b.button("Keep"):
        st.rerun()


st.title("Levels")
levels = store.levels()
by_name = {x.name: x for x in levels}
opened = ui.editor_bar("level", "Level", list(by_name))
if opened is None:
    st.stop()
old = by_name.get(opened)
base = old or Level("New level")
# The levels the app comes with can be looked at and played, not changed.
locked = old is not None and old.name in {x.name for x in ui.STARTER_LEVELS}
if locked:
    st.info("This built-in level can't be changed or deleted. Press New to make your own.")

with st.form(f"level_{old.name if old else 'new'}"):
    name = st.text_input("Level name", old.name if old else "", disabled=old is not None)
    a, b, c = st.columns(3)
    balls = a.number_input("Number of balls", 1, 200, base.balls, disabled=locked)
    green = b.number_input("Green time (seconds)", 0, 60, base.green_seconds, disabled=locked)
    purple = c.number_input("Purple time (seconds)", 0, 60, base.purple_seconds, disabled=locked)

    a, b = st.columns(2)
    shooter_sel = a.radio("Shooters", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                          index=list(SELECTORS).index(base.shooter_selector), disabled=locked)
    shooters = a.multiselect("Specific shooters", SHOOTERS, base.shooters,
                             help="Used with Specific. Odd are low, even are high.", disabled=locked)
    window_sel = b.radio("Windows", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                         index=list(SELECTORS).index(base.window_selector), disabled=locked)
    windows = b.multiselect("Specific windows", WINDOWS, base.windows,
                            help="Used with Specific. Odd are low, even are high.", disabled=locked)

    a, b = st.columns(2)
    high_speed = a.slider("High shooters: speed", 1, 4, base.high_speed, disabled=locked)
    high_angle = a.slider("High shooters: angle", 0, 7, base.high_angle, disabled=locked)
    low_speed = b.slider("Low shooters: speed", 1, 4, base.low_speed, disabled=locked)
    low_angle = b.slider("Low shooters: angle", 0, 7, base.low_angle, disabled=locked)

    a, b = st.columns(2)
    rotation = a.radio("Moving windows", list(ROTATIONS), format_func=ROTATIONS.get,
                       index=list(ROTATIONS).index(base.rotation), disabled=locked)
    move = b.radio("Time on each window when moving", list(SPEEDS), format_func=SPEEDS.get,
                   index=list(SPEEDS).index(base.move_speed), disabled=locked)
    saved = st.form_submit_button("Save", type="primary", disabled=locked)

if saved and not locked:
    name = name.strip()
    if old is None and any(x.name == name for x in levels):
        st.error(f"There is already a level called {name}.")
    else:
        try:
            level = Level(name=name, balls=balls, green_seconds=green, purple_seconds=purple,
                          seconds_between_balls=base.seconds_between_balls,
                          shooter_selector=shooter_sel, window_selector=window_sel,
                          shooters=tuple(shooters), windows=tuple(windows),
                          high_speed=high_speed, high_angle=high_angle,
                          low_speed=low_speed, low_angle=low_angle,
                          rotation=rotation, move_speed=move)
        except ValueError as error:
            st.error(str(error))
        else:
            store.save_level(level)
            ui.flash(f"Saved {name}.")
            ui.saved_editor("level", name)
            st.rerun()

if old and not locked and st.button("Delete level"):
    confirm_delete(old.name)
