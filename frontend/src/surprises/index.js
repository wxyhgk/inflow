import Arrived from "./Arrived.jsx";
import { SEEN } from "./surprises.js";
import Surprises from "./Surprises.jsx";

export default {
  id: "surprises",
  parts: { "bonds.one": Surprises, "page.toast": Arrived },
  keeps: [SEEN],
};
