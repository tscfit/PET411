import React, { useEffect, useState } from 'react';
import { ExternalLink, Play, RefreshCw, Smile, Sparkles } from 'lucide-react';
import { authedApiFetch } from '../lib/aiAuthFetch';
import { getSpeciesDisplayName } from '../lib/speciesThemes';
import type { Pet, PetVideoItem } from '../types/pet411';
import { BottomSheet } from './BottomSheet';

interface FunnyVideosScreenProps {
  pet: Pet;
}

const FUNNY_MOODS = [
  {
    id: 'funny',
    label: 'Funny Moments',
    query: 'funny moments and hilarious cute clips for kids',
  },
  {
    id: 'babies',
    label: 'Cute Babies',
    query: 'adorable baby animals being cute and playful for kids',
  },
  {
    id: 'tricks',
    label: 'Silly Tricks',
    query: 'silly tricks zoomies and goofy playtime for kids',
  },
  {
    id: 'laugh',
    label: 'Try Not To Laugh',
    query: 'try not to laugh wholesome family friendly pet compilation',
  },
] as const;

export function FunnyVideosScreen({ pet }: FunnyVideosScreenProps) {
  const speciesDisplay = getSpeciesDisplayName(pet.species, pet.customSpecies);
  const petLabel = pet.breed ? `${pet.breed} (${speciesDisplay})` : speciesDisplay;

  const [activeMood, setActiveMood] = useState<string>(FUNNY_MOODS[0].query);
  const [videos, setVideos] = useState<PetVideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [playingVideo, setPlayingVideo] = useState<PetVideoItem | null>(null);

  const loadFunnyVideos = async (moodQuery: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await authedApiFetch('/api/pet-videos/funny', {
        method: 'POST',
        body: JSON.stringify({
          pet: {
            name: pet.name,
            species: pet.species,
            customSpecies: pet.customSpecies,
            breed: pet.breed,
          },
          mood: moodQuery,
        }),
      });
      const data = (await res.json()) as { videos?: PetVideoItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load funny YouTube videos right now.');
      }
      setVideos(data.videos ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load funny videos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setVideos([]);
    setPlayingVideo(null);
    void loadFunnyVideos(activeMood);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pet.id, pet.species, pet.breed]);

  return (
    <div className="space-y-5">
      {/* Fun Kid-Friendly Header */}
      <section className="rounded-3xl bg-[#111111] text-white p-5 border-2 border-[#111111] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-extrabold text-[#FACC15] inline-flex items-center gap-1.5">
            <Smile className="w-4 h-4" />
            Kids Zone · Free YouTube Pet Videos
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Funny {pet.breed || speciesDisplay} Videos!
          </h1>
          <p className="text-xs text-white/80">
            Family-friendly YouTube laughs picked just for {pet.name} ({petLabel}).
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadFunnyVideos(activeMood)}
          className="min-h-[46px] px-4 rounded-2xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Finding Videos...' : 'New Funny Clips'}
        </button>
      </section>

      {/* Big Kid-Friendly Mood Picker */}
      <div className="flex flex-wrap items-center gap-2">
        {FUNNY_MOODS.map((mood) => {
          const selected = activeMood === mood.query;
          return (
            <button
              key={mood.id}
              type="button"
              onClick={() => {
                setActiveMood(mood.query);
                void loadFunnyVideos(mood.query);
              }}
              className={`min-h-[46px] px-4 rounded-2xl text-xs sm:text-sm font-extrabold border-2 transition-colors ${
                selected
                  ? 'bg-[#FACC15] text-[#111111] border-[#111111]'
                  : 'bg-white text-[#111111] border-black/15 hover:bg-[#FEF9C3]'
              }`}
            >
              {mood.label}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          className="rounded-2xl p-4 bg-red-50 border border-red-200 text-xs font-semibold text-red-700"
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      {/* Video Cards Grid */}
      {loading && videos.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-3xl overflow-hidden border-2 border-black/10 animate-pulse"
            >
              <div className="aspect-video bg-[#FEF9C3]" />
              <div className="p-4 space-y-2">
                <div className="h-4 bg-black/10 rounded w-3/4" />
                <div className="h-3 bg-black/10 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border-2 border-black/10 text-center space-y-3">
          <Sparkles className="w-8 h-8 mx-auto text-[#111111]" />
          <h2 className="font-display text-base font-extrabold text-[#111111]">
            Ready for {pet.name}’s Funny Clips!
          </h2>
          <p className="text-xs text-[#52524B] max-w-sm mx-auto">
            Tap any category above to load silly, kid-safe YouTube videos starring{' '}
            {pet.breed || speciesDisplay}s.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((video) => (
            <article
              key={video.videoId}
              className="bg-white rounded-3xl overflow-hidden border-2 border-[#111111]/12 flex flex-col justify-between hover:border-[#111111] transition-colors"
            >
              <button
                type="button"
                onClick={() => setPlayingVideo(video)}
                className="relative aspect-video bg-[#111111] overflow-hidden group text-left"
              >
                <img
                  src={`https://img.youtube.com/vi/${video.videoId}/hqdefault.jpg`}
                  alt={video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                />
                <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 flex items-center justify-center transition-colors">
                  <span className="w-14 h-14 rounded-full bg-[#FACC15] text-[#111111] border-2 border-[#111111] flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                </div>
                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#111111]/90 text-[#FACC15] text-[11px] font-extrabold">
                  {video.category}
                </span>
              </button>

              <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <h2 className="font-display text-sm font-extrabold text-[#111111] line-clamp-2">
                    {video.title}
                  </h2>
                  <p className="text-[11px] font-bold text-[#52524B]">{video.channel}</p>
                  <p className="text-xs text-[#52524B] line-clamp-2 leading-relaxed">
                    {video.summary}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/8">
                  <button
                    type="button"
                    onClick={() => setPlayingVideo(video)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] border border-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Watch Now
                  </button>
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#52524B] hover:text-[#111111] inline-flex items-center gap-1"
                  >
                    YouTube
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Kid-Safe Inline YouTube Player Sheet */}
      <BottomSheet
        open={Boolean(playingVideo)}
        onClose={() => setPlayingVideo(null)}
        title={playingVideo?.title ?? 'Funny Pet Video'}
        subtitle={playingVideo ? `${playingVideo.channel} · ${playingVideo.category}` : undefined}
        maxWidthClass="lg:max-w-3xl"
        footer={
          playingVideo ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-[#52524B] truncate">{playingVideo.summary}</p>
              <a
                href={playingVideo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 rounded-xl bg-[#111111] text-[#FACC15] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                Open in YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : undefined
        }
      >
        {playingVideo?.videoId && (
          <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${playingVideo.videoId}?rel=0`}
              title={playingVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
