"""cubesat_twin: Python reference implementation of the CubeTwin L1 models.

Follows the same specifications (spec/models/*.md) and parameter files
(spec/parameters/*.json) as the TypeScript core (packages/core). Standard library only.
Educational and research software: simulated data, not flight software.
"""
from .constants import AU, J_PER_WH, MU_EARTH, R_EARTH, STEFAN_BOLTZMANN
from .eclipse import critical_beta_deg, eclipse_fraction, in_cylindrical_shadow, sphere_view_factor_to_earth
from .geometry import geometry_at, geometry_context, power_at, shadow_at
from .hardware import HardwareRegistry, expand_registry_document, load_hardware
from .mission import apply_overrides, load_parameter_file, load_parameters, validate_parameters
from .orbit import (angular_momentum, circular_orbit, circular_speed, orbit_normal, orbital_period, propagate_two_body,
                    semi_major_axis, specific_energy)
from .prng import xoshiro128ss
from .reference import reference_mission, reference_scenarios, scenario_parameters
from .simulate import CORE_VERSION, MODEL_VERSIONS, battery_rates, simulate
from .solar import solar_array
from .spacecraft import ATTITUDE_MODES, attitude_matrix, box_faces, face_illumination
from .sun import julian_date, sun_position
from .thermal import thermal_rate, thermal_step, to_celsius, to_kelvin

__version__ = CORE_VERSION
