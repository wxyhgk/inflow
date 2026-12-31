// 写法见 src/motion/index.js
export default {
  press: { stiffness: 632, damping: 50 },
  morph: { stiffness: 195, damping: 21 },
  grow: { stiffness: 110, damping: 13 },
  open: { time: 0.5, ease: [0.2, 0.7, 0.2, 1] },
  fade: { time: 0.4, ease: [0.25, 0.1, 0.25, 1] },
  reveal: { time: 1.5, ease: [0.3, 0.5, 0.3, 1] },
  loop: { time: 1 },
};
