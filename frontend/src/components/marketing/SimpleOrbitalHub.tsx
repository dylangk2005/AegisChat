/**
 * Cụm minh họa kết nối mạng lưới trò chuyện chuyển từ `business-categories.tsx` của Simple Light.
 */
import { Baby, EyeOff, Heart, Image as ImageIcon, Lock, MessageCircle, Users, Video } from "lucide-react";

export function SimpleOrbitalHub() {
  return (
    <section>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="pb-12 md:pb-20">
          <div className="relative flex h-[324px] items-center justify-center overflow-hidden">
            {/* Chấm xanh trang trí */}
            <div className="absolute -z-10 opacity-75" aria-hidden="true">
              <svg width={164} height={41} viewBox="0 0 164 41" fill="none">
                <circle cx={1} cy={8} r={1} fill="#3B82F6" fillOpacity="0.24" />
                <circle cx={1} cy={15} r={1} fill="#3B82F6" />
                <circle cx={8} cy={8} r={1} fill="#3B82F6" />
                <circle cx={8} cy={15} r={1} fill="#3B82F6" />
                <circle cx={15} cy={15} r={1} fill="#3B82F6" fillOpacity="0.64" />
                <circle cx={1} cy={26} r={1} fill="#3B82F6" fillOpacity="0.64" />
                <circle cx={8} cy={33} r={1} fill="#3B82F6" />
                <circle cx={163} cy={8} r={1} fill="#3B82F6" fillOpacity="0.24" />
                <circle cx={163} cy={15} r={1} fill="#3B82F6" />
                <circle cx={156} cy={8} r={1} fill="#3B82F6" />
                <circle cx={156} cy={15} r={1} fill="#3B82F6" />
                <circle cx={149} cy={15} r={1} fill="#3B82F6" fillOpacity="0.64" />
                <circle cx={163} cy={26} r={1} fill="#3B82F6" fillOpacity="0.64" />
                <circle cx={156} cy={33} r={1} fill="#3B82F6" />
              </svg>
            </div>

            {/* Quầng sáng xanh mờ */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -z-10 h-40 w-[432px] rounded-full bg-blue-500/35 blur-3xl"
            />

            {/* Đường lưới kiến trúc & tia sáng chạy ngang */}
            <div className="absolute inset-x-0 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 -z-10 h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
            <div className="absolute inset-x-[200px] top-1/2 -z-10 h-px bg-gradient-to-r from-transparent via-blue-500/60 to-transparent" />
            <div className="sl-pulse-line absolute inset-x-0 top-1/2 -z-10 h-px -translate-y-[82px] bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
            <div className="sl-pulse-line sl-pulse-line-delayed absolute inset-x-0 top-1/2 -z-10 h-px translate-y-[82px] bg-gradient-to-r from-transparent via-gray-200 to-transparent" />

            {/* Đường chéo */}
            <div className="hidden sm:block absolute inset-x-[300px] top-1/2 -z-10 h-px rotate-[20deg] bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
            <div className="hidden sm:block absolute inset-x-[300px] top-1/2 -z-10 h-px -rotate-[20deg] bg-gradient-to-r from-transparent via-gray-200 to-transparent" />

            {/* Đường dọc */}
            <div className="absolute inset-y-0 left-1/2 -z-10 w-px -translate-x-[216px] bg-gradient-to-b from-gray-200 to-transparent" />
            <div className="absolute inset-y-0 left-1/2 -z-10 w-px translate-x-[216px] bg-gradient-to-t from-gray-200 to-transparent" />

            {/* Tâm giữa: Logo AegisChat với vòng sáng xoay */}
            <div className="sl-orb-ring relative z-10">
              <div className="animate-sl-breath-1">
                <div className="sl-orb-node flex h-24 w-24 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.04]">
                  <img src="/logo.svg" alt="AegisChat" className="relative h-9 w-9" />
                </div>
              </div>
            </div>

            {/* Các vòng vệ tinh xung quanh */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="absolute -translate-x-[136px]">
                <div className="animate-sl-breath-2">
                  <div className="sl-orb-node flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <MessageCircle className="relative h-5 w-5 text-blue-600" />
                  </div>
                </div>
              </div>

              <div className="absolute translate-x-[136px]">
                <div className="animate-sl-breath-3">
                  <div className="sl-orb-node flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <Baby className="relative h-5 w-5 text-emerald-600" />
                  </div>
                </div>
              </div>

              <div className="absolute -translate-x-[216px] -translate-y-[82px]">
                <div className="animate-sl-breath-3">
                  <div className="sl-orb-node flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <ImageIcon className="relative h-6 w-6 text-gray-700" />
                  </div>
                </div>
              </div>

              <div className="absolute translate-x-[216px] -translate-y-[82px]">
                <div className="animate-sl-breath-2">
                  <div className="sl-orb-node flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <Video className="relative h-6 w-6 text-gray-700" />
                  </div>
                </div>
              </div>

              <div className="absolute translate-x-[216px] translate-y-[82px]">
                <div className="animate-sl-breath-1">
                  <div className="sl-orb-node flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <EyeOff className="relative h-6 w-6 text-blue-600" />
                  </div>
                </div>
              </div>

              <div className="absolute -translate-x-[216px] translate-y-[82px]">
                <div className="animate-sl-breath-2">
                  <div className="sl-orb-node flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-lg shadow-black/[0.03]">
                    <Users className="relative h-6 w-6 text-gray-700" />
                  </div>
                </div>
              </div>

              <div className="hidden sm:block absolute -translate-x-[292px] opacity-50">
                <div className="animate-sl-breath-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-200/70 bg-white shadow-md">
                    <Lock className="h-4 w-4 text-gray-600" />
                  </div>
                </div>
              </div>

              <div className="hidden sm:block absolute translate-x-[292px] opacity-50">
                <div className="animate-sl-breath-2">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-200/70 bg-white shadow-md">
                    <Heart className="h-4 w-4 text-rose-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
