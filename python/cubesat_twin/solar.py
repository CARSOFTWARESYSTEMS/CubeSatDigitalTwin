"""Body-mounted solar array (L1). Mirrors solar.ts."""


# #region excerpt:solar
def solar_array(faces, illumination, in_shadow, irradiance, cell_efficiency, conversion_efficiency):
    if len(illumination) != len(faces):
        raise ValueError("One illumination factor per face is required.")
    per_face = []
    for f, c in zip(faces, illumination):
        if c < 0 or c > 1 + 1e-12:
            raise ValueError("Illumination factors must lie in [0, 1].")
        per_face.append(0.0 if in_shadow else irradiance * f["cell_area"] * cell_efficiency * c)
    raw = sum(per_face)
    return {"per_face_w": per_face, "raw_w": raw, "bus_w": raw * conversion_efficiency}
# #endregion excerpt:solar
