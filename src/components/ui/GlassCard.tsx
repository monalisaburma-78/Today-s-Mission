import { motion, HTMLMotionProps } from "framer-motion";
import { cn } from "@/utils/cn";

interface GlassCardProps extends HTMLMotionProps<"div"> {
  hover?: boolean;
  glow?: boolean;
  className?: string;
}

export function GlassCard({ hover = false, glow = false, className, children, ...props }: GlassCardProps) {
  return (
    <motion.div
      className={cn(
        "relative rounded-2xl border border-white/[0.08] bg-white/[0.04] backdrop-blur-xl",
        "shadow-[0_8px_32px_rgba(0,0,0,0.4)]",
        hover && "cursor-pointer transition-all duration-300 hover:border-white/[0.15] hover:bg-white/[0.07] hover:shadow-[0_20px_60px_rgba(0,0,0,0.5)]",
        glow && "shadow-[0_0_30px_rgba(99,102,241,0.15)] border-indigo-500/20",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
