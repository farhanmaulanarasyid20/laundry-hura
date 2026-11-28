import React, { useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';

const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function TiltCard({
  children,
  className = '',
  maxTilt = 6,
  glowColor = 'rgba(56, 189, 248, 0.16)',
  delay = 0,
  initialAnimate = false,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glowColor?: string;
  delay?: number;
  initialAnimate?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const spotX = useMotionValue(50);
  const spotY = useMotionValue(50);
  const spotOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24, mass: 0.5 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24, mass: 0.5 });
  const glowOpacity = useSpring(spotOpacity, { stiffness: 220, damping: 26 });

  const sheenBackground = useMotionTemplate`radial-gradient(280px circle at ${spotX}% ${spotY}%, ${glowColor}, transparent 70%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    rawRotateY.set((px - 0.5) * maxTilt * 2);
    rawRotateX.set((0.5 - py) * maxTilt * 2);
    spotX.set(px * 100);
    spotY.set(py * 100);
    spotOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    spotOpacity.set(0);
  };

  const motionProps = initialAnimate
    ? {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.42, delay, ease: EASE_SMOOTH },
      }
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.08 },
        transition: { duration: 0.4, delay, ease: EASE_SMOOTH },
      };

  return (
    <motion.div
      ref={cardRef}
      {...motionProps}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        prefersReduced
          ? undefined
          : {
              transformPerspective: 1050,
              rotateX,
              rotateY,
            }
      }
      className={`relative will-change-transform ${className}`}
    >
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{
            background: sheenBackground,
            opacity: glowOpacity,
          }}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
        />
      )}
      {children}
    </motion.div>
  );
}
