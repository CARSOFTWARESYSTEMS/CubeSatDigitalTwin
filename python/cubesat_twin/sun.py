"""Sun position: USNO 'Computing Approximate Solar Coordinates'. Mirrors sun.ts."""
import math
from datetime import datetime

from .constants import AU, DAY, DEG, JD_J2000


def julian_date(iso_utc: str) -> float:
    s = iso_utc.replace("Z", "+00:00")
    dt = datetime.fromisoformat(s)
    return dt.timestamp() / DAY + 2440587.5


# #region excerpt:sun
def sun_position(jd: float):
    D = jd - JD_J2000
    g = (357.529 + 0.98560028 * D) * DEG
    q = 280.459 + 0.98564736 * D
    L_deg = q + 1.915 * math.sin(g) + 0.02 * math.sin(2 * g)
    L = L_deg * DEG
    R = 1.00014 - 0.01671 * math.cos(g) - 0.00014 * math.cos(2 * g)
    e = (23.439 - 0.00000036 * D) * DEG
    direction = (math.cos(L), math.cos(e) * math.sin(L), math.sin(e) * math.sin(L))
    return {"direction": direction, "distance_m": R * AU, "ecliptic_longitude_deg": ((L_deg % 360) + 360) % 360}
# #endregion excerpt:sun
