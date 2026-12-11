"""Sensor Node assembly: printed parts + component stand-ins, in the Body Frame (+X = Front)."""

import build123d as bd
from cad import model

from lid import lid, plunger
from stand_ins import aa_holder, gy521, gy521_screws, led, lid_screws, perfboard, switch, uec3
from tub import tub


def sensor_node_parts():
    """Every part of the assembly, placed (the layout already put them in world coordinates)."""
    printed = [tub().shape, lid().shape, plunger().shape]
    bought = [
        uec3().shape, gy521().shape, gy521_screws().shape, perfboard().shape,
        aa_holder().shape, led().shape, switch().shape, lid_screws().shape,
    ]
    return printed + bought


@model
def assembly():
    return bd.Compound(children=sensor_node_parts(), label="sensor_node")


if __name__ == "__main__":
    assembly()
