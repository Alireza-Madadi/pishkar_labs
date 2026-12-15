import { readPack } from "../../packages/contracts/src/pack";
import { readScene } from "../../packages/contracts/src/scene";
import stem from "./stem.json" with { type: "json" };
import room from "./room.json" with { type: "json" };

export const roomScene = readScene(room);
export const sciencePack = readPack(stem);
