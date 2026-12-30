"""The score sheet (the old program printed this with JasperReports)."""

from .models import RoundResult


def score_sheet(r: RoundResult) -> str:
    minutes, seconds = divmod(r.duration_seconds, 60)
    rows = [
        ("Round ID", r.id if r.id is not None else "-"),
        ("Player ID", r.player_id),
        ("Player name", r.player_name),
        ("Date and time", r.played_at.strftime("%Y-%m-%d %H:%M:%S %Z").strip()),
        ("Level", r.level_name),
        ("Balls played", r.balls),
        ("Goals", r.goals),
        ("Greens", r.greens),
        ("Purples", r.purples),
        ("Reds", r.reds),
        ("Offsides", r.offsides),
        ("Time", f"{int(minutes):02d}:{seconds:05.2f}"),
        ("Score", r.score),
    ]
    head = "Super Soccer Tech PRO - SCORE SHEET"
    return "\n".join([head, "-" * len(head), *(f"{k:<15}{v}" for k, v in rows)])
