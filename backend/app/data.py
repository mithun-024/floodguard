"""Demonstration data. Every record here is flagged is_demo and labelled as such in the UI."""
SOURCE = "Demonstration dataset (approximate locations compiled from press coverage; not an official record)"

CATEGORIES = [
    "Waterlogged road", "Flooded underpass", "Overflowing drain",
    "Lake or canal overflow", "Water entering buildings", "Other",
]
SEVERITIES = ["low", "moderate", "high", "critical"]

HISTORICAL = [
    ("Silk Board Junction", 12.9176, 77.6233, "critical", 2022),
    ("Hebbal Flyover", 13.0358, 77.5970, "high", 2023),
    ("KR Circle Underpass", 12.9762, 77.5870, "high", 2022),
    ("Bellandur", 12.9270, 77.6730, "critical", 2022),
    ("Manyata Tech Park", 13.0451, 77.6200, "high", 2022),
    ("Mahadevapura", 12.9910, 77.6970, "high", 2022),
    ("Nayandahalli Junction", 12.9425, 77.5305, "high", 2024),
    ("Yelahanka", 13.1007, 77.5963, "moderate", 2022),
    ("Agara Lake Road", 12.9232, 77.6475, "high", 2023),
    ("Kodigehalli Gate", 13.0600, 77.5870, "moderate", 2024),
    ("Marathahalli Bridge", 12.9569, 77.7011, "moderate", 2022),
    ("Okalipuram Underpass", 12.9800, 77.5712, "moderate", 2023),
    ("KR Puram", 13.0050, 77.6955, "moderate", 2023),
    ("Hennur Junction", 13.0350, 77.6400, "low", 2025),
    ("Koramangala 5th Block", 12.9352, 77.6245, "moderate", 2022),
]

# (category, severity, description, lat, lng, label, minutes_ago, status)
DEMO_REPORTS = [
    ("Flooded underpass", "high", "Underpass holding knee-deep water; two-wheelers turning back.", 12.9763, 77.5872, "KR Circle underpass", 12, "verified"),
    ("Waterlogged road", "critical", "Water across the carriageway on the flyover approach.", 12.9172, 77.6226, "Silk Board Junction", 25, "verified"),
    ("Overflowing drain", "moderate", "Stormwater drain overflowing onto the service road.", 13.0352, 77.5975, "Hebbal flyover service road", 40, "pending"),
    ("Lake or canal overflow", "high", "Lake outflow spilling across the road shoulder.", 12.9248, 77.6735, "Bellandur, Outer Ring Road", 55, "verified"),
    ("Waterlogged road", "moderate", "Standing water at the gate, traffic slowing.", 13.0446, 77.6194, "Manyata Tech Park gate", 90, "pending"),
    ("Waterlogged road", "low", "Shallow water near the bridge approach.", 12.9562, 77.7002, "Marathahalli bridge", 150, "pending"),
    ("Flooded underpass", "critical", "Underpass impassable for cars.", 12.9421, 77.5298, "Nayandahalli junction", 210, "verified"),
    ("Waterlogged road", "moderate", "Water pooling along the main road.", 13.0997, 77.5955, "Yelahanka main road", 320, "pending"),
    ("Overflowing drain", "low", "Minor overflow at the crossing.", 12.9350, 77.6241, "Koramangala 5th Block", 600, "verified"),
    ("Waterlogged road", "high", "Road under water at the lake edge.", 12.9229, 77.6471, "Agara Lake Road", 1500, "resolved"),
    ("Waterlogged road", "moderate", "Water cleared after drain unblocked.", 13.0602, 77.5866, "Kodigehalli gate", 2900, "resolved"),
    ("Water entering buildings", "high", "Duplicate of an earlier report at the same address.", 12.9905, 77.6965, "Mahadevapura", 4300, "rejected"),
    ("Waterlogged road", "low", "Receded within the hour.", 13.0047, 77.6951, "KR Puram", 7000, "resolved"),
    ("Flooded underpass", "moderate", "Pumped out by civic crew.", 12.9798, 77.5712, "Okalipuram underpass", 9000, "resolved"),
]
