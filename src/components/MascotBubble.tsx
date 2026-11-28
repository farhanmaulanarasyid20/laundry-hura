import React from 'react';
import { motion } from 'motion/react';

export function SmilingLaundryMascot({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <motion.div
      className={`inline-flex items-center justify-center ${className}`}
      whileHover={{ rotate: [-2, 3, -1, 0], scale: 1.06 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        aria-label="Maskot Bubu Hura Laundry"
      >
        {/* Outer soap bubble aura */}
        <circle cx="60" cy="60" r="54" fill="#E0F2FE" stroke="#38BDF8" strokeWidth="3" />
        <motion.circle
          cx="96"
          cy="24"
          r="10"
          fill="#FDF2F8"
          stroke="#F472B6"
          strokeWidth="2.5"
          animate={{ y: [0, -3, 0], scale: [1, 1.05, 1] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.circle
          cx="22"
          cy="92"
          r="8"
          fill="#FEF9C3"
          stroke="#FACC15"
          strokeWidth="2.5"
          animate={{ y: [0, 3, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 4.1, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
        />
        {/* Clean smiling shirt body */}
        <path
          d="M36 42L47 33C50 37 55 39 60 39C65 39 70 37 73 33L84 42L94 55L83 62L78 56V87C78 89.2091 76.2091 91 74 91H46C43.7909 91 42 89.2091 42 87V56L37 62L26 55L36 42Z"
          fill="#0EA5E9"
          stroke="#0369A1"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Cute smiling face on shirt */}
        <circle cx="52" cy="61" r="3.2" fill="#FFFFFF" />
        <circle cx="68" cy="61" r="3.2" fill="#FFFFFF" />
        <circle cx="47" cy="66" r="2.8" fill="#F472B6" />
        <circle cx="73" cy="66" r="2.8" fill="#F472B6" />
        <path
          d="M53 69C55 73 65 73 67 69"
          stroke="#FEF08A"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Sparkle highlight */}
        <motion.path
          d="M27 32L29 27L31 32L36 34L31 36L29 41L27 36L22 34L27 32Z"
          fill="#FACC15"
          animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '29px 34px' }}
        />
      </svg>
    </motion.div>
  );
}

export function FloatingBubblesLayer() {
  const bubbles = [
    {
      size: 46,
      left: '4%',
      top: '74%',
      delay: 0,
      duration: 7.2,
      driftX: 12,
      driftY: -28,
      color:
        'border-sky-300/70 bg-gradient-to-br from-white/70 to-sky-100/40 dark:border-sky-500/40 dark:from-sky-400/15 dark:to-sky-500/5',
    },
    {
      size: 28,
      left: '21%',
      top: '82%',
      delay: 0.9,
      duration: 6.4,
      driftX: -10,
      driftY: -24,
      color:
        'border-pink-300/70 bg-gradient-to-br from-white/70 to-pink-100/40 dark:border-pink-500/40 dark:from-pink-400/15 dark:to-pink-500/5',
    },
    {
      size: 64,
      left: '43%',
      top: '9%',
      delay: 1.4,
      duration: 8.6,
      driftX: 14,
      driftY: -22,
      color:
        'border-sky-300/60 bg-gradient-to-br from-white/70 to-sky-50/40 dark:border-sky-400/30 dark:from-sky-400/10 dark:to-transparent',
    },
    {
      size: 34,
      left: '77%',
      top: '18%',
      delay: 0.4,
      duration: 7.5,
      driftX: -12,
      driftY: -26,
      color:
        'border-amber-300/70 bg-gradient-to-br from-white/70 to-amber-100/40 dark:border-amber-400/40 dark:from-amber-400/15 dark:to-transparent',
    },
    {
      size: 52,
      left: '89%',
      top: '70%',
      delay: 1.8,
      duration: 8.2,
      driftX: -14,
      driftY: -30,
      color:
        'border-sky-300/70 bg-gradient-to-br from-white/70 to-sky-100/40 dark:border-sky-500/40 dark:from-sky-500/15 dark:to-transparent',
    },
    {
      size: 22,
      left: '61%',
      top: '82%',
      delay: 2.3,
      duration: 6.8,
      driftX: 9,
      driftY: -20,
      color:
        'border-pink-300/70 bg-gradient-to-br from-white/70 to-pink-100/40 dark:border-pink-400/40 dark:from-pink-400/15 dark:to-transparent',
    },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {bubbles.map((b, idx) => (
        <motion.span
          key={idx}
          style={{
            width: `${b.size}px`,
            height: `${b.size}px`,
            left: b.left,
            top: b.top,
          }}
          initial={{ opacity: 0.35, scale: 0.92 }}
          animate={{
            y: [0, b.driftY, 0],
            x: [0, b.driftX, 0],
            scale: [0.96, 1.07, 0.96],
            opacity: [0.42, 0.78, 0.42],
          }}
          transition={{
            duration: b.duration,
            delay: b.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className={`absolute rounded-full border-2 backdrop-blur-[2px] ${b.color}`}
        />
      ))}
    </div>
  );
}

export function WashingMachineIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="3" width="24" height="26" rx="5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2" />
      <line x1="4" y1="9" x2="28" y2="9" stroke="#0284C7" strokeWidth="2" />
      <circle cx="9" cy="6" r="1.2" fill="#EC4899" />
      <circle cx="13" cy="6" r="1.2" fill="#FACC15" />
      <circle cx="16" cy="19" r="6.5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
      <motion.path
        d="M12.5 19.5C14 17.5 18 21.5 19.5 18.5"
        stroke="#38BDF8"
        strokeWidth="2"
        strokeLinecap="round"
        animate={{ rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        style={{ transformOrigin: '16px 19px' }}
      />
    </svg>
  );
}
