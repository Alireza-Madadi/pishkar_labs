import type { Chapter } from "../packages/contracts/src/play";

export const tide: Chapter = {
  title: "One Breath to the Tide", role: "Harbor sound recordist", ambience: "sea",
  scene: "The pier boards tremble under your feet. In your left ear, under the chain noise, you hear three knocks. Then two. Nastaran shouts from the end of the pier: \"The empty boat is back!\" A yellow lantern light sweeps across the water. You have time to listen once more before the tide rises.",
  goal: "Find out who is trapped under the pier before the tide.", event: "A wave strikes the pilings.",
  entities: [
    { name: "Receiver", kind: "control", x: 0, z: 1, description: "It has two channels: water and the pier hull.", shape: "box", color: "#79efd7", motion: "pulse" },
    { name: "Nastaran", kind: "person", x: -3, z: 4, description: "She has a wet rope wrapped around her forearm.", shape: "tower", color: "#ff995e" },
    { name: "Empty boat", kind: "mount", x: 4, z: 6, description: "Its floor is covered in broken shells.", shape: "box", motion: "float" },
    { name: "Life ring", kind: "item", portable: true, x: 1, z: 0, description: "Its rope is still tied to the pier.", shape: "ring", color: "#ff7135" },
    { name: "Lantern", kind: "place", x: -5, y: 2, z: 10, description: "It stands on the tip of the breakwater.", shape: "orb", motion: "pulse", color: "#ffc357" }
  ],
  beats: [
    { after: 7, next: 1, event: "The first wave passed. The knocks now come from under your feet. Nastaran runs toward you.", cue: "metal",
      signal: { source: "Nastaran", label: "Three knocks from the left, a pause, then two knocks.", notes: [235, 235, 235, 0, 0, 190, 190] },
      choices: [{ label: "Listen to the hull", target: "Receiver", result: "The metal trembles under your fingers. Someone answers from inside the hatch.", next: 2, cue: "metal" },
        { label: "Call Nastaran", target: "self", result: "Nastaran changed course. Her light fell on a wet hand.", next: 3 }] },
    { after: 8, next: 4, event: "Water ran across the boards. The knocking stopped and the boat struck the pier.", move: { actor: "Nastaran", x: -1, y: 0, z: 1 },
      choices: [{ label: "Knock three times", target: "Receiver", result: "Three knocks came back. The sound is beside the hatch.", next: 2 }] },
    { after: 12, next: 3, goal: "Show Nastaran where the hatch is.", event: "Nastaran followed the vibration and found the lock.", move: { actor: "Nastaran", x: -1, y: 0, z: 0 },
      choices: [{ label: "Shout toward the hatch", target: "self", result: "Her lamp held on the lock. Nastaran pulled the pin.", next: 5 }] },
    { after: 18, next: 5, event: "A cough came from under the hatch. Nastaran caught the boy's arm.", move: { actor: "Nastaran", x: 0, y: 0, z: 2 },
      choices: [{ label: "Pass the life ring", requires: "Life ring", target: "self", result: "The boy grabbed the ring and rolled onto the pier. He put a hand on your headphone: \"It wasn't me this time.\"", next: 6 }] },
    { after: 10, next: 3, event: "The boat broke away from the pier. The boy waves from the gap between the boards.", move: { actor: "Empty boat", x: 1, y: 0, z: 3 },
      choices: [{ label: "Alert the harbor", target: "self", result: "The rescue boat's light settled on the water. They opened the hatch from below.", next: 6 }] },
    { after: 8, next: 6, event: "Nastaran pulled him up. All three of you sit on the wet boards.", cue: "grass", choices: [] },
    { after: 19, next: 7, goal: "The boy is safe. More knocks come from the right. An echo or an answer?", event: "Fog covered the harbor mouth. Nastaran said: \"I can't see him anymore. Play the tape back.\"",
      signal: { source: "Empty boat", label: "Two low knocks from the right, a pause, then three knocks below.", notes: [190, 190, 0, 0, 235, 235, 235] },
      choices: [{ label: "Report the second signal to the harbor tower", target: "self", result: "The spotlight turned right. A pair of hands clung to the boat's edge. The rescue boat set out.", next: 8 },
        { label: "Compare both sounds on the receiver", target: "Receiver", result: "An echo does not change the order of the knocks. The second recording is the reverse of the first.", next: 7 }] },
    { after: 18, next: 9, goal: "Before the boat's trail disappears, tell the tower where the second sound came from.", event: "The current carried the boat beyond the breakwater. The tower extended the search to the harbor entrance.",
      move: { actor: "Empty boat", x: 12, y: 0, z: 10 },
      choices: [{ label: "Report the right side of the pier", target: "self", result: "The tower fixed the position. A rescue engine passed beside you.", next: 8 }] },
    { after: 10, next: 10, goal: "Listen to the radio.", event: "Static on the radio. \"The second person is with us too.\" The boy took the headset. Two knocks, a pause, three knocks. Laughter came from the radio.",
      signal: { source: "Receiver", label: "Two knocks and three knocks, this time up close.", notes: [190, 190, 0, 0, 235, 235, 235] }, choices: [] },
    { after: 0, next: 9, goal: "The boy is safe. The search for the second person continues. Bring the recording to the tower.", event: "Fog", choices: [] },
    { after: 0, next: 10, goal: "Both are back. Now you can ask the boy where he learned that code.", event: "Return", choices: [] }
  ]
};
