"""One-node thermal balance (L1). Mirrors thermal.ts."""
from .constants import KELVIN, STEFAN_BOLTZMANN


# #region excerpt:thermal
def thermal_rate(temp_k, q, p):
    if not temp_k > 0:
        raise ValueError("Temperature must be positive kelvin.")
    emitted = p["emissivity"] * STEFAN_BOLTZMANN * p["total_area_m2"] * temp_k ** 4
    net = q["solar"] + q["albedo"] + q["infrared"] - q["battery_stored"] - q["rf"] - emitted
    return net / p["heat_capacity"]
# #endregion excerpt:thermal


def thermal_step(temp_k, h, inputs_at, p):
    k1 = thermal_rate(temp_k, inputs_at(0.0), p)
    k2 = thermal_rate(temp_k + (h / 2) * k1, inputs_at(h / 2), p)
    k3 = thermal_rate(temp_k + (h / 2) * k2, inputs_at(h / 2), p)
    k4 = thermal_rate(temp_k + h * k3, inputs_at(h), p)
    return temp_k + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4)


def to_kelvin(c):
    return c + KELVIN


def to_celsius(k):
    return k - KELVIN
