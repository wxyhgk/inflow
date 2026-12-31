// 写法见 src/motion/index.js
export default {
  press: { stiffness: 632, damping: 50 },
  morph: { stiffness: 195, damping: 17 },
  grow: { stiffness: 140, damping: 11 },
  open: { stiffness: 195, damping: 21 },
  fade: { time: 0.3, ease: [0.25, 0.1, 0.25, 1] },
  reveal: { time: 0.9, ease: [0.3, 0.5, 0.3, 1] },
  loop: { time: 0.8 },
};
