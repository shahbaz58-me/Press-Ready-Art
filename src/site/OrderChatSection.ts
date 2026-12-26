export function renderOrderChatSection(): string {
  return `  <!-- ==================== CHAT WITH US ABOUT YOUR ORDER ==================== -->
  <section id="order-chat" class="py-16 sm:py-24 bg-white border-t border-[#E6EBE8] relative z-20 scroll-mt-20">
    <div class="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">

        <div class="lg:col-span-5 text-left">
          <span class="inline-flex items-center justify-center font-display text-[11px] font-bold tracking-[0.16em] uppercase text-[#1EAA68]">
            Live Order Thread
          </span>
          <h2 class="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#111111]">
            Live Chat is Available!
          </h2>
          <p class="mt-4 font-sans text-base text-[#4B5563] leading-relaxed">
            Ask questions, share files and follow progress in one place.
          </p>
          <p class="mt-3 font-sans text-sm text-[#555555] leading-relaxed">
            Every brief opens a message thread inside <strong class="font-semibold text-[#111111]">Your Order</strong> so artwork notes, proofs, and revisions stay attached to the job.
          </p>

          <div class="mt-7 flex flex-wrap items-center gap-3">
            <a href="/#order-form" class="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-[4px] bg-[#1EAA68] hover:bg-[#178d56] text-white text-sm font-semibold transition-colors whitespace-nowrap">
              <span>Order Now</span>
              <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
            </a>
          </div>
        </div>

        <div class="lg:col-span-7">
          <div class="rounded-2xl border border-[#DCE4DF] bg-[#F4F7F6] p-3 sm:p-4 overflow-hidden shadow-[0_8px_28px_rgba(17,17,17,0.04)]" role="img" aria-label="Mockup of the live chat window inside Your Order showing client and assigned designer messages">
            <!-- Header bar -->
            <div class="flex items-center justify-between gap-3 rounded-xl bg-white border border-[#E6EBE8] px-4 py-3 shadow-[0_1px_2px_rgba(17,17,17,0.03)]">
              <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <span class="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#1EAA68]/10 text-[#1EAA68] shrink-0" aria-hidden="true">
                  <i class="fa-regular fa-comments text-sm"></i>
                  <span class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#1EAA68] ring-2 ring-white"></span>
                </span>
                <div class="min-w-0 text-left">
                  <p class="font-display text-sm sm:text-[15px] font-bold text-[#111111] leading-tight truncate">
                    Your Order &mdash; Live Messages
                  </p>
                  <p class="font-sans text-[11px] sm:text-xs text-[#68736D] leading-tight mt-0.5 truncate">
                    Prepress &amp; Dieline Review
                  </p>
                </div>
              </div>
              <span class="shrink-0 inline-flex items-center justify-center px-3.5 py-1.5 rounded-full border border-[#1EAA68] bg-white text-[11px] sm:text-xs font-semibold text-[#1EAA68] whitespace-nowrap">
                Order thread
              </span>
            </div>

            <!-- Thread body -->
            <div class="px-1.5 sm:px-3 pt-5 pb-4 space-y-5">
              <!-- Timestamp pill -->
              <div class="flex justify-center">
                <span class="inline-flex items-center px-3.5 py-1 rounded-full bg-white border border-[#E6EBE8] text-[11px] font-medium text-[#4B5563]">
                  Today, 2:18 PM
                </span>
              </div>

              <!-- Client message 1 + PDF attachment -->
              <div class="flex flex-col items-end text-left">
                <span class="text-[11px] font-medium text-[#4B5563] mb-1.5 pr-1">You</span>
                <div class="max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-tr-[4px] bg-[#1EAA68] text-white px-4 sm:px-5 py-3 text-[13px] sm:text-sm leading-relaxed shadow-[0_1px_2px_rgba(30,170,104,0.2)]">
                  Uploaded the updated box dieline PDF and Pantone references for this month&rsquo;s run.
                </div>
                <div class="mt-2.5 inline-flex items-center gap-3 rounded-xl bg-white border border-[#E6EBE8] px-3.5 py-2.5 shadow-[0_2px_6px_rgba(17,17,17,0.04)]">
                  <svg viewBox="0 0 32 36" class="w-7 h-8 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M4 3a3 3 0 0 1 3-3h14l10 10v23a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V3Z" fill="#1EAA68" />
                    <path d="M21 0l10 10h-7a3 3 0 0 1-3-3V0Z" fill="#178d56" />
                    <text x="17" y="24" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700" font-family="system-ui, -apple-system, sans-serif">PDF</text>
                  </svg>
                  <div class="text-left leading-tight">
                    <p class="font-sans text-xs sm:text-[13px] font-semibold text-[#111111]">carton-specs-v2.pdf</p>
                    <p class="font-sans text-[11px] text-[#68736D] mt-0.5 tabular-nums">2.4 MB</p>
                  </div>
                </div>
              </div>

              <!-- Assigned designer message -->
              <div class="flex flex-col items-start text-left">
                <span class="text-[11px] font-medium text-[#4B5563] mb-1.5 pl-1">Your Assigned Designer</span>
                <div class="max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-tl-[4px] bg-[#E8ECEA] border border-[#DCE4DF]/70 text-[#111111] px-4 sm:px-5 py-3 text-[13px] sm:text-sm leading-relaxed">
                  Received. Checking bleed, fold marks, and finish layers now &mdash; I will upload the proof here for your review.
                </div>
              </div>

              <!-- Client message 2 + Delivered indicator -->
              <div class="flex flex-col items-end text-left">
                <span class="text-[11px] font-medium text-[#4B5563] mb-1.5 pr-1">You</span>
                <div class="max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-tr-[4px] bg-[#1EAA68] text-white px-4 sm:px-5 py-3 text-[13px] sm:text-sm leading-relaxed shadow-[0_1px_2px_rgba(30,170,104,0.2)]">
                  Great, keep the spot varnish on its own named layer.
                </div>
                <span class="mt-1.5 inline-flex items-center gap-1.5 pr-1 text-[11px] font-medium text-[#4B5563]">
                  <i class="fa-solid fa-check text-[#1EAA68] text-[10px]" aria-hidden="true"></i>
                  <span>Delivered</span>
                </span>
              </div>
            </div>

            <!-- Composer bar -->
            <div class="mt-1 pt-2 px-1 sm:px-2 pb-1 flex items-center gap-2.5 sm:gap-3">
              <span class="shrink-0 inline-flex items-center justify-center w-8 h-8 text-[#1EAA68]" aria-hidden="true">
                <i class="fa-solid fa-paperclip text-base sm:text-lg -rotate-45"></i>
              </span>
              <div class="flex-1 min-w-0 rounded-full bg-white border border-[#E6EBE8] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm text-[#68736D] text-left truncate">
                Write a message or attach files&hellip;
              </div>
              <span class="shrink-0 inline-flex items-center justify-center rounded-full bg-[#1EAA68] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white">
                Send
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  </section>`;
}
