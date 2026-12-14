"use client";
// What is drawn over each scene. A scene that is missing here has only its picture and its words.
import type { ComponentType } from "react";
import { Differs, Failure, Recovery, Rehearsal, Suspects } from "./draw/story";
import { Inside, Twin } from "./draw/build";
import * as V from "./draw/views";

export const DRAWINGS: Partial<Record<number, ComponentType<{ n: number }>>> = {
  7: V.Operations, 8: V.Success, 9: V.Needs, 10: V.Limits, 11: V.Thread, 12: V.Digital, 13: Twin, 14: V.Laws, 15: V.Features, 16: Inside, 17: V.Network, 18: V.Machine, 19: V.Energy,
  21: V.Computer, 22: V.Loop, 23: V.Autonomy, 25: Rehearsal, 26: Failure, 27: V.Stranger, 28: V.Gates, 29: V.Layers, 30: V.Evidence, 31: V.Tests, 32: V.Reviews, 33: V.Deployer, 34: V.Speed,
  37: V.Wake, 38: V.Hello, 39: V.Orbit, 40: V.Delivery, 42: Differs, 43: Suspects, 44: Recovery, 45: V.Around, 46: V.Conjunction,
};
