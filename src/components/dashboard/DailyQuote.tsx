import { motion } from "framer-motion";
import { Quote } from "lucide-react";
import { getDailyQuote } from "@/utils/quotes";

export function DailyQuote() {
  const { text, author } = getDailyQuote();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8 }}
      className="flex items-start gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-4"
    >
      <Quote className="h-5 w-5 text-indigo-400/60 flex-shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-medium text-slate-300 leading-relaxed italic">
          "{text}"
        </p>
        <p className="mt-1.5 text-xs text-slate-600 font-medium">— {author}</p>
      </div>
    </motion.div>
  );
}
