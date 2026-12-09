"""Independent source and geometry audit for Ch. 11 Quiz 4 (ch11-quiz).

Run: python3 tools/verify_ch11_quiz.py
Original angles, lengths, arc ratios and official answers are checked
independently of animation label strings.
"""
import json
import math
import re
from pathlib import Path
from figcheck import ang, build_points, check_anim

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data/src/ch11-quiz.json").read_text(encoding="utf-8"))
Q = {q["code"]: q for s in DATA["sections"] for q in s["questions"]}


def near(a, b, label):
    assert a is not None and math.isclose(a, b, abs_tol=1e-7), (label, a, b)


def angle(points, names):
    return ang(points[names[0]], points[names[1]], points[names[2]])


def length(points, names):
    return math.dist(points[names[0]], points[names[1]])


def parallel(points, seg_a, seg_b):
    u = [points[seg_a[1]][i] - points[seg_a[0]][i] for i in (0, 1)]
    v = [points[seg_b[1]][i] - points[seg_b[0]][i] for i in (0, 1)]
    near(u[0] * v[1] - u[1] * v[0], 0, "parallel " + seg_a + " " + seg_b)


def collinear(points, names):
    for c in names[2:]:
        parallel(points, names[:2], names[0] + c)


def cyclic(points, names):
    near(angle(points, names[:3]) + angle(points, names[2:] + names[:1]), 180, "cyclic " + names)


def arc_deg(points, start_pt, end_pt, avoid=None):
    heading = lambda k: math.degrees(math.atan2(points[k][1], points[k][0])) % 360
    aa, bb = heading(start_pt), heading(end_pt)
    delta = (bb - aa) % 360
    if avoid:
        return 360 - delta if (heading(avoid) - aa) % 360 < delta else delta
    return min(delta, 360 - delta)


EXPECTED = {
    "A1": {"OAN": 32, "OAM": 32, "OMA": 90, "ONA": 90, "MOD": 122},
    "A2": {"RPS": 50, "PTS": 25, "RPQ": 25, "PRS": 50, "PQS": 50, "PSQ": 55},
    "A3": {"BAE": 140, "ABE": 20, "AEB": 20, "BAC": 20, "CAE": 120, "CDE": 60},
    "A4": {"CAO": 18, "OCA": 18, "AOC": 144, "AOD": 120, "AOB": 60},
    "B1": {"OMA": 90, "OMB": 90},
    "B2": {"ABD": 48, "BAD": 90, "BDA": 42, "ACD": 48, "ADC": 66, "BDC": 24},
    "B3": {"BAC": 90, "ABC": 45, "ACB": 45, "ADC": 135},
    "B4": {"ADK": 37, "AKB": 75, "DCK": 33, "BCD": 70, "ACB": 37, "ABD": 33, "KBC": 38, "ABC": 71},
    "Bonus": {"CBD": 60, "CFD": 60, "CDA": 90, "CDB": 90, "DCB": 30, "BFD": 30},
}

EQUAL = {
    "A1": ["AB", "AC"],
    "A2": ["PR", "RT"],
    "A3": ["AE", "AB", "BC"],
    "B1": ["AM", "MB"],
    "B2": ["AC", "CD"],
    "Bonus": ["AD", "DB"],
}

COL = {
    "A1": ["AOD", "AMB", "ANC"],
    "A2": ["PQT", "SRT"],
    "A3": ["AFC", "BFE"],
    "A4": ["BOED", "AEC"],
    "B1": ["AMB", "OMC"],
    "B2": ["BOD", "AEC"],
    "B3": ["BOC"],
    "B4": ["AKC", "BKD"],
    "Bonus": ["ADB", "ECF"],
}

CYCLIC = {
    "A2": "PQRS",
    "A3": "ACDE",
    "B2": "ABCD",
    "B3": "ABCD",
    "B4": "ABCD",
    "Bonus": "CFBD",
}

ANSWERS = {
    "B1": ["15", None, "9"],
    "B2": ["24"],
    "B3": ["135"],
    "B4": [None, "71"],
    "Bonus": ["30"],
}

refs = json.loads((ROOT / "data/src/theorem-abbreviations.json").read_text(encoding="utf-8"))
approved = {
    v["abbreviation"]
    for g in ("theorems", "basicAngleRules", "otherGeometryReasons")
    for v in refs[g].values()
}

assert len(Q) == 9 and [len(s["questions"]) for s in DATA["sections"]] == [4, 5]
assert [Q["A" + str(i)]["answer"] for i in range(1, 5)] == ["C", "B", "B", "A"]
assert Q["Bonus"].get("bonus") is True and Q["Bonus"]["marks"] == 3
assert sum(q["marks"] for q in DATA["sections"][0]["questions"]) == 8
assert sum(q["marks"] for q in DATA["sections"][1]["questions"] if not q.get("bonus")) == 20

players = [(k, q["anim"]) for k, q in Q.items()] + [
    (c["id"], c["demo"]["opts"]["anim"]) for c in DATA.get("cards", []) if c.get("demo")
]

for key, a in players:
    bad = check_anim(a, key)
    assert not bad, bad
    assert a["layout"] == "side-by-side" and a["readable"] and a["intro"], key
    assert a["steps"][-1]["final"] and a["steps"][-1]["clearGoal"], key
    assert "\\" not in a["steps"][-1].get("answer", ""), (key, "plain SVG badge")
    p = build_points(a)
    for names, value in EXPECTED.get(key, {}).items():
        near(angle(p, names), value, key + " " + names)
    for names in COL.get(key, []):
        collinear(p, names)
    if key in CYCLIC:
        cyclic(p, CYCLIC[key])
    if key in EQUAL:
        for n in EQUAL[key][1:]:
            near(length(p, n), length(p, EQUAL[key][0]), key + " " + n)

    centre = [n for n, s in a["points"].items() if s.get("centre")][-1]
    marks = {}
    for s in a["steps"]:
        zh = re.findall(r"\$(.*?)\$", s["zh"])
        en = re.findall(r"\$(.*?)\$", s["en"])
        assert len(zh) == 1 and zh == en, (key, "bilingual formula", s["zh"], s["en"])
        assert zh[0] == "\\quad ".join(s["mathLines"]), (key, "formula lines")
        assert all("$" not in m and not re.search(r"[\u3400-\u9fff]", m) for m in s["mathLines"]), key
        assert all(r in approved for r in s.get("ref", "").split("; ") if r), (key, s.get("ref"))
        for t in s.get("ticks", []) + [[centre, n, 1] for n in s.get("radii", [])]:
            count = t[2] if len(t) > 2 else 1
            assert 1 <= count <= 3, (key, "tick style")
            size = length(p, t[:2])
            if count in marks:
                near(size, marks[count], key + " equality group " + str(count))
            marks[count] = size
        for n in s.get("radii", []):
            near(length(p, centre + n), 1, key + " main-circle radius")

    if key in ANSWERS:
        assert [v["input"] for v in Q[key]["answers"]] == ANSWERS[key], key
    print("PASS", key)

# Specific geometric invariants from source statements
p_a1 = build_points(Q["A1"]["anim"])
near(length(p_a1, "OM"), length(p_a1, "ON"), "A1 OM=ON")

p_a4 = build_points(Q["A4"]["anim"])
near(arc_deg(p_a4, "A", "D") / arc_deg(p_a4, "D", "C"), 5.0, "A4 AD:DC = 5:1")

p_b1 = build_points(Q["B1"]["anim"])
near(length(p_b1, "OB") * 17 / 17, 1.0, "B1 unit radius")
near(length(p_b1, "AB") / length(p_b1, "OB"), 30 / 17, "B1 AB/OB = 30/17")
near(length(p_b1, "OM") / length(p_b1, "OB"), 8 / 17, "B1 OM/OB = 8/17")
near(length(p_b1, "MC") / length(p_b1, "OB"), 9 / 17, "B1 MC/OB = 9/17")

p_b3 = build_points(Q["B3"]["anim"])
u_b3 = arc_deg(p_b3, "D", "C")
near(arc_deg(p_b3, "B", "A") / u_b3, 3.0, "B3 BA = 3u")
near(arc_deg(p_b3, "A", "D") / u_b3, 2.0, "B3 AD = 2u")

p_bon = build_points(Q["Bonus"]["anim"])
for side in ("BC", "CA"):
    near(length(p_bon, side), length(p_bon, "AB"), "Bonus ABC equil " + side)
for side in ("EF", "FD"):
    near(length(p_bon, side), length(p_bon, "DE"), "Bonus DEF equil " + side)

# Verify every numerical angle in English stems is present in initial givens
def wedge(p, names):
    v = p[names[1]]
    return (names[1], tuple(sorted(round(math.atan2(p[k][1] - v[1], p[k][0] - v[0]), 8)
                                    for k in (names[0], names[2]))))

given_count = 0
for code, q in Q.items():
    a = q["anim"]
    p = build_points(a)
    shown = {wedge(p, v[1] + v[0] + v[2]): v[3] for v in a.get("givens", {}).get("arcs", [])}
    for chain, value in re.findall(r"((?:\\angle\s+[A-Z]{3}\s*=\s*)+)(\d+)\^\\circ", q["stem"]["en"]):
        for names in re.findall(r"\\angle\s+([A-Z]{3})", chain):
            assert shown.get(wedge(p, names)) == value + "°", (code, names, value, shown)
            given_count += 1

assert "`" not in (ROOT / "data/src/ch11-quiz.json").read_text(encoding="utf-8"), "no markdown backticks"
assert ["O", "C"] not in Q["A4"]["anim"]["segments"] and ["C", "O"] not in Q["A4"]["anim"]["segments"], "A4 omits OC initially"

for code, q in Q.items():
    for step in q["anim"]["steps"]:
        assert not any("concyclic" in m or "cyclic quadrilateral" in m for m in step["mathLines"]), (code, step["mathLines"])
    for step in q["solution"]["steps"]:
        for line in (step.get("math") or "").split("\n"):
            disp = re.sub(r"\\(?:text|mathrm|overset\{\\frown\})\s*\{([^{}]*)\}", r"\1", line)
            disp = re.sub(r"\\[a-zA-Z]+", "X", disp).replace("{", "").replace("}", "")
            assert len(disp) <= 44, (code, "long math line", len(disp), line)

print("PASS: 9 questions + %d cards verified (%d initial numerical angle givens matched)"
      % (len(DATA.get("cards", [])), given_count))
