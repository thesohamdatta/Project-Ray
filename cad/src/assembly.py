"""Sensor Node assembly: printed parts + component stand-ins, in the Body Frame (+X = Front)."""

import build123d as bd
from cad import model

from stand_ins import aa_holder, gy521, gy521_screws, perfboard, uec3
from tub import tub


def sensor_node_parts():
    """Every part of the assembly, placed (the layout already put them in world coordinates)."""
    return [tub().shape, uec3().shape, gy521().shape, gy521_screws().shape, perfboard().shape, aa_holder().shape]


@model
def assembly():
    return bd.Compound(children=sensor_node_parts(), label="sensor_node")


if __name__ == "__main__":
    assembly()
