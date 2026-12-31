import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Camera,
  Check,
  Dumbbell,
  ExternalLink,
  Loader2,
  MapPin,
  Mic,
  Play,
  RefreshCw,
  Scale,
  Send,
  ShoppingCart,
  Sparkles,
  Square,
  Upload,
  Utensils,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authedApiFetch } from '../lib/aiAuthFetch';
import { formatAgeFromBirthday } from '../lib/dateUtils';
import { isSupportedImageFile, normalizeImageFile } from '../lib/mediaVault';
import {
  cleanBreedForSearch,
  getYouTubeEmbedUrl,
  isNativeYouTubeAvailable,
  openYouTubeExternally,
  searchNativeYouTubeVideos,
} from '../lib/nativeYouTube';
import { getSpeciesDisplayName } from '../lib/speciesThemes';
import type { PetAiBillingStatus } from '../hooks/usePetAiSubscription';
import type {
  GroomingTask,
  Medication,
  Pet,
  PetAiCarePlan,
  PetAiMessage,
  PetFoodPriceResult,
  PetPhotoIdentification,
  PetVideoItem,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { PetAiPlanBanner } from './PetAiPaywallCard';
import { PetCameraModal } from './PetCameraModal';

export type PetAiSubTab = 'plan' | 'photo' | 'videos' | 'chat';

interface PetAiScreenProps {
  pet: Pet;
  medications: Medication[];
  groomingTasks: GroomingTask[];
  adultMode?: boolean;
  initialSubTab?: PetAiSubTab;
  billing: PetAiBillingStatus | null;
  billingLoading: boolean;
  activatingPayment: boolean;
  checkoutOpened: boolean;
  liveRemainingMs: number;
  startingCheckout: boolean;
  checkoutUrl: string;
  portalUrl: string;
  billingError: string;
  billingNotice: string;
  onMarkCheckoutOpened: () => void;
  onConfirmPaymentCompleted: () => Promise<boolean>;
  onStartCheckout: () => Promise<{ ok: boolean; needsCoach?: boolean; url?: string }>;
  onRefreshBilling: (forceStripeRefresh?: boolean) => Promise<void>;
  onOpenBillingPortal: () => Promise<void>;
  onOpenPaymentCoach: () => void;
  onOpenWeightLog?: () => void;
  onApplyPhotoBaseline: (
    pet: Pet,
    id: PetPhotoIdentification,
  ) => Promise<void>;
}

const VIDEO_TOPICS = [
  { id: 'care', label: 'Complete Care', query: 'complete care guide and daily routine' },
  { id: 'food', label: 'Diet & Food', query: 'healthy diet feeding guide and nutrition' },
  { id: 'health', label: 'Health & Weight', query: 'health signs vet tips and healthy weight' },
  { id: 'training', label: 'Exercise & Enrichment', query: 'exercise enrichment and training tips' },
] as const;

const BODY_CONDITION_LABELS: Record<
  PetPhotoIdentification['visualBodyCondition'],
  { label: string; toneClass: string }
> = {
  underweight: { label: 'Underweight', toneClass: 'text-amber-700' },
  ideal: { label: 'Ideal Condition', toneClass: 'text-emerald-700' },
  slightly_overweight: { label: 'Slightly Above Ideal', toneClass: 'text-amber-700' },
  overweight: { label: 'Overweight', toneClass: 'text-red-700' },
  unable_to_assess: { label: 'Photo Angle Limited', toneClass: 'text-[var(--species-muted)]' },
};

const FOOD_CATEGORY_LABELS = {
  primary_diet: 'Primary Diet',
  fresh_topper: 'Fresh Add-In / Treat',
  hydration: 'Hydration',
  avoid: 'Avoid / Limit',
};

const AI_VOICE_OPTIONS = [
  { id: 'Puck', label: 'Warm Male (Puck)' },
  { id: 'Charon', label: 'Deep Male (Charon)' },
  { id: 'Fenrir', label: 'Calm Male (Fenrir)' },
  { id: 'Kore', label: 'Friendly Female (Kore)' },
] as const;

type AiVoiceId = (typeof AI_VOICE_OPTIONS)[number]['id'];

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = window.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Could not read audio recording.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function PetAiScreen({
  pet,
  medications,
  groomingTasks,
  adultMode = false,
  initialSubTab = 'chat',
  billing,
  billingLoading,
  activatingPayment,
  checkoutOpened,
  liveRemainingMs,
  startingCheckout,
  checkoutUrl,
  portalUrl,
  billingError,
  billingNotice,
  onMarkCheckoutOpened,
  onConfirmPaymentCompleted,
  onStartCheckout,
  onRefreshBilling,
  onOpenBillingPortal,
  onOpenPaymentCoach,
  onOpenWeightLog,
  onApplyPhotoBaseline,
}: PetAiScreenProps) {
  const [subTab, setSubTab] = useState<PetAiSubTab>(initialSubTab);
  const aiLockedByBilling = Boolean(billing && !billing.hasAccess);

  // Sync external deep-link subTab changes (e.g. clicking Care Videos from Home)
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Reset per-pet cached results when switching pets
  const [plan, setPlan] = useState<PetAiCarePlan | null>(null);
  const [planGoal, setPlanGoal] = useState('Balanced weight, coat health, and daily enrichment');
  const [dietPref, setDietPref] = useState('');
  const [shopLocation, setShopLocation] = useState(() => {
    try {
      return window.localStorage.getItem('pet411_shop_location_v1') || '';
    } catch {
      return '';
    }
  });
  const [foodPrices, setFoodPrices] = useState<Record<string, PetFoodPriceResult>>({});
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState('');

  // Photo ID & Weight Control state
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [identification, setIdentification] = useState<PetPhotoIdentification | null>(null);
  const [identifying, setIdentifying] = useState(false);
  const [idError, setIdError] = useState('');
  const photoUploadInputId = 'pet411-ai-photo-upload';
  const [appliedBaseline, setAppliedBaseline] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  // YouTube Video Library state
  const [videoTopic, setVideoTopic] = useState<string>(VIDEO_TOPICS[0].query);
  const [videos, setVideos] = useState<PetVideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [videoError, setVideoError] = useState('');
  const [playingVideo, setPlayingVideo] = useState<PetVideoItem | null>(null);

  // Chat + Voice Advisor state
  const [messages, setMessages] = useState<PetAiMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState('');
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('pet411_ai_voice_reply_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [selectedVoice, setSelectedVoice] = useState<AiVoiceId>(() => {
    try {
      const saved = window.localStorage.getItem('pet411_ai_voice_name_v1') as AiVoiceId | null;
      return AI_VOICE_OPTIONS.some((v) => v.id === saved) ? (saved as AiVoiceId) : 'Puck';
    } catch {
      return 'Puck';
    }
  });
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingAudioMsgId, setLoadingAudioMsgId] = useState<string | null>(null);
  const [autoplayBlockedMsgId, setAutoplayBlockedMsgId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [requestingMic, setRequestingMic] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcribingVoice, setTranscribingVoice] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const createdAudioUrlsRef = useRef<string[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const speechRecTranscriptRef = useRef<string>('');
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const speciesDisplay = getSpeciesDisplayName(pet.species, pet.customSpecies);

  const stopVoicePlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSpeakingMsgId(null);
    setAutoplayBlockedMsgId(null);
  };

  const cleanupRecordingStream = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // ignore abort errors
      }
      speechRecRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRequestingMic(false);
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const revokeAllAudioUrls = () => {
    createdAudioUrlsRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore revoke errors
      }
    });
    createdAudioUrlsRef.current = [];
  };

  useEffect(() => {
    return () => {
      stopVoicePlayback();
      cleanupRecordingStream();
      revokeAllAudioUrls();
    };
  }, []);

  const petContextPayload = useMemo(
    () => ({
      name: pet.name,
      species: pet.species,
      customSpecies: pet.customSpecies,
      breed: pet.breed,
      age: formatAgeFromBirthday(pet.birthday),
      weight: pet.weight,
      weightUnit: pet.weightUnit,
      notes: pet.notes,
      medications: medications
        .filter((m) => m.petId === pet.id && m.active)
        .map((m) => ({ name: m.name, dosage: m.dosage, frequency: m.frequency })),
      groomingTasks: groomingTasks
        .filter((t) => t.petId === pet.id)
        .map((t) => ({ title: t.title, nextDueDate: t.nextDueDate })),
    }),
    [pet, medications, groomingTasks],
  );

  // Clear per-pet state whenever the user switches pets at the top!
  useEffect(() => {
    stopVoicePlayback();
    cleanupRecordingStream();
    revokeAllAudioUrls();
    setPlan(null);
    setPlanError('');
    setFoodPrices({});
    setPriceError('');
    setIdentification(null);
    setPhotoPreview('');
    setIdError('');
    setAppliedBaseline(false);
    setVideos([]);
    setVideoError('');
    setPlayingVideo(null);
    setMessages([]);
    setChatError('');
    setVoiceNotice('');
  }, [pet.id]);

  // Smoothly scroll chat to newest message
  useEffect(() => {
    if (chatScrollRef.current && messages.length > 0) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length, sendingChat]);

  // Auto-load YouTube care videos when entering the Videos tab for this pet
  const fetchVideosForPet = async (topicQuery: string) => {
    if (aiLockedByBilling) return;
    setLoadingVideos(true);
    setVideoError('');
    const cleanBreed = cleanBreedForSearch(pet.breed);
    const subjectPrimary = cleanBreed
      ? `${cleanBreed} ${speciesDisplay}`
      : speciesDisplay;

    try {
      if (isNativeYouTubeAvailable()) {
        const nativeVideos = await searchNativeYouTubeVideos({
          query: `${subjectPrimary} ${topicQuery} care guide`,
          fallbackQuery: `${speciesDisplay} ${topicQuery} care guide`,
          category: 'Care Video',
          summaryFallback: `Helpful ${cleanBreed || speciesDisplay} care video from YouTube.`,
          maxResults: 6,
        });
        if (nativeVideos.length > 0) {
          setVideos(nativeVideos);
          return;
        }
      }

      const res = await authedApiFetch('/api/pet-ai/videos', {
        method: 'POST',
        body: JSON.stringify({
          pet: petContextPayload,
          topic: topicQuery,
        }),
      });
      const data = (await res.json()) as { videos?: PetVideoItem[]; error?: string };
      if (!res.ok) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'Could not load YouTube video library.');
      }
      setVideos(data.videos ?? []);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to load videos.');
    } finally {
      setLoadingVideos(false);
    }
  };

  useEffect(() => {
    if (!aiLockedByBilling && subTab === 'videos' && videos.length === 0 && !loadingVideos && !videoError) {
      void fetchVideosForPet(videoTopic);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, pet.id, aiLockedByBilling]);

  // 1b. Fetch Lowest Online & Local Pickup Prices for Recommended Foods
  const fetchLowestFoodPrices = async (foodTitles: string[], locOverride?: string) => {
    const cleanTitles = foodTitles.filter(Boolean).slice(0, 5);
    if (cleanTitles.length === 0 || aiLockedByBilling) return;
    setLoadingPrices(true);
    setPriceError('');
    const loc = (locOverride ?? shopLocation).trim();
    if (loc) {
      try {
        window.localStorage.setItem('pet411_shop_location_v1', loc);
      } catch {
        // ignore storage errors
      }
    }
    try {
      const res = await authedApiFetch('/api/pet-ai/food-prices', {
        method: 'POST',
        body: JSON.stringify({
          pet: petContextPayload,
          foods: cleanTitles,
          location: loc || undefined,
        }),
      });
      const data = (await res.json()) as { prices?: PetFoodPriceResult[]; error?: string };
      if (!res.ok) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'Could not load lowest food prices right now.');
      }
      const map: Record<string, PetFoodPriceResult> = {};
      for (const entry of data.prices ?? []) {
        map[entry.foodTitle.toLowerCase()] = entry;
      }
      setFoodPrices(map);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : 'Unable to check lowest food prices.');
    } finally {
      setLoadingPrices(false);
    }
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setPriceError('Enter your ZIP code or city above to find nearby store pickup prices.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coordsLabel = `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`;
        setShopLocation(coordsLabel);
        if (plan) {
          const buyable = plan.foodRecommendations
            .filter((f) => f.category !== 'avoid')
            .map((f) => f.title);
          void fetchLowestFoodPrices(buyable, coordsLabel);
        }
      },
      () => {
        setPriceError('Location permission blocked — type your ZIP code or city for local pickup prices.');
      },
      { timeout: 8000 },
    );
  };

  // 1. Generate Care Plan (Health, Fitness & Food Recommendations)
  const handleGeneratePlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoadingPlan(true);
    setPlanError('');
    setFoodPrices({});
    setPriceError('');
    try {
      const res = await authedApiFetch('/api/pet-ai/care-plan', {
        method: 'POST',
        body: JSON.stringify({
          pet: petContextPayload,
          goal: planGoal,
          dietaryPreference: dietPref,
          adultMode,
        }),
      });
      const data = (await res.json()) as { plan?: PetAiCarePlan; error?: string };
      if (!res.ok || !data.plan) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'Unable to generate nutrition and fitness plan.');
      }
      setPlan(data.plan);
      const buyableFoods = data.plan.foodRecommendations
        .filter((f) => f.category !== 'avoid')
        .map((f) => f.title);
      if (buyableFoods.length > 0) {
        void fetchLowestFoodPrices(buyableFoods);
      }
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to generate care plan.');
    } finally {
      setLoadingPlan(false);
    }
  };

  // 2. Photo Identification & Weight Baseline Comparison
  const analyzePhotoData = async (imageDataUrl: string, mimeType: string) => {
    if (!imageDataUrl) return;
    setIdentifying(true);
    setIdError('');
    setAppliedBaseline(false);
    try {
      const res = await authedApiFetch('/api/pet-ai/identify', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          mimeType,
          currentWeight: pet.weight > 0 ? pet.weight : undefined,
          currentWeightUnit: pet.weightUnit,
          petName: pet.name,
        }),
      });
      const data = (await res.json()) as {
        identification?: PetPhotoIdentification;
        error?: string;
      };
      if (!res.ok || !data.identification) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'Could not analyze this photo.');
      }
      setIdentification(data.identification);
    } catch (err) {
      setIdError(err instanceof Error ? err.message : 'Unable to identify pet from photo.');
    } finally {
      setIdentifying(false);
    }
  };

  const loadPhotoFile = async (file: File) => {
    if (!isSupportedImageFile(file)) {
      setIdError('Please choose a JPG, PNG, or WebP photo.');
      return;
    }
    setIdError('');
    setLoadingPhoto(true);
    setIdentification(null);
    setAppliedBaseline(false);
    try {
      const normalized = await normalizeImageFile(file);
      setPhotoPreview(normalized.dataUrl);
      setPhotoMime(normalized.mimeType);
      setLoadingPhoto(false);
      // Automatically run breed & weight baseline analysis right after picking/taking the photo
      void analyzePhotoData(normalized.dataUrl, normalized.mimeType);
    } catch (err) {
      setLoadingPhoto(false);
      setIdError(err instanceof Error ? err.message : 'Could not load that photo.');
    }
  };

  const handleSelectPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    void loadPhotoFile(file);
  };

  const handleAnalyzePhoto = async () => {
    await analyzePhotoData(photoPreview, photoMime);
  };

  const toggleVoiceReply = () => {
    setVoiceReplyEnabled((prev) => {
      const next = !prev;
      if (!next) stopVoicePlayback();
      try {
        window.localStorage.setItem('pet411_ai_voice_reply_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleChangeVoice = (nextVoice: AiVoiceId) => {
    setSelectedVoice(nextVoice);
    stopVoicePlayback();
    try {
      window.localStorage.setItem('pet411_ai_voice_name_v1', nextVoice);
    } catch {
      // ignore storage errors
    }
  };

  const playAudioUrl = async (msgId: string, audioUrl: string) => {
    stopVoicePlayback();
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.src = audioUrl;
    audio.onended = () => {
      setSpeakingMsgId((current) => (current === msgId ? null : current));
    };
    audio.onerror = () => {
      setSpeakingMsgId((current) => (current === msgId ? null : current));
      setVoiceNotice('Could not play that voice reply. Tap Listen to try again.');
    };
    try {
      setSpeakingMsgId(msgId);
      setAutoplayBlockedMsgId(null);
      await audio.play();
    } catch {
      setSpeakingMsgId(null);
      setAutoplayBlockedMsgId(msgId);
    }
  };

  const speakMessage = async (
    msgId: string,
    text: string,
    existingAudioUrl?: string,
    existingVoice?: string,
  ) => {
    setVoiceNotice('');
    if (speakingMsgId === msgId) {
      stopVoicePlayback();
      return;
    }
    if (existingAudioUrl && existingVoice === selectedVoice) {
      await playAudioUrl(msgId, existingAudioUrl);
      return;
    }

    stopVoicePlayback();
    setLoadingAudioMsgId(msgId);
    try {
      const res = await authedApiFetch('/api/pet-ai/speak', {
        method: 'POST',
        body: JSON.stringify({
          text,
          voice: selectedVoice,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        voice?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'Could not generate voice audio right now.');
      }

      const audioUrl = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
      createdAudioUrlsRef.current.push(audioUrl);
      const usedVoice = data.voice || selectedVoice;

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, audioUrl, voice: usedVoice } : m)),
      );
      setLoadingAudioMsgId(null);
      await playAudioUrl(msgId, audioUrl);
    } catch (err) {
      setLoadingAudioMsgId(null);
      setVoiceNotice(err instanceof Error ? err.message : 'Unable to generate voice reply.');
    }
  };

  // 3. Conversational Pet AI Chat (Replies with BOTH Text & Voice)
  const sendQuestion = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sendingChat) return;
    stopVoicePlayback();
    setVoiceNotice('');

    const userMsg: PetAiMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    };
    const priorMessages = messages;
    const nextHistory = [...priorMessages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setSendingChat(true);
    setChatError('');
    setLastFailedQuestion('');

    try {
      const res = await authedApiFetch('/api/pet-ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          pet: petContextPayload,
          messages: priorMessages.map((m) => ({ role: m.role, text: m.text })),
          question: clean,
          voiceMode: voiceReplyEnabled,
          adultMode,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        if (res.status === 402) void onRefreshBilling();
        throw new Error(data.error || 'PET411 AI could not reply right now.');
      }

      const assistantMsgId = `a_${Date.now()}`;
      const replyText = data.reply;
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          text: replyText,
          timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        },
      ]);

      if (voiceReplyEnabled) {
        void speakMessage(assistantMsgId, replyText);
      }
    } catch (err) {
      // Preserve the user's request so they never lose what they typed or spoke, and allow 1-tap retry
      setMessages(priorMessages);
      setChatInput(clean);
      setLastFailedQuestion(clean);
      setChatError(err instanceof Error ? err.message : 'Unable to contact PET411 AI.');
    } finally {
      setSendingChat(false);
    }
  };

  // 3b. Voice Question Recording (MediaRecorder + Gemini Transcribe, with Browser SpeechRecognition fallback)
  const startBrowserSpeechFallback = (): boolean => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onstart: (() => void) | null;
        onresult: ((e: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onstart: (() => void) | null;
        onresult: ((e: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecCtor) return false;

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      speechRecTranscriptRef.current = '';
      speechRecRef.current = recognition;

      recognition.onstart = () => {
        setRequestingMic(false);
        setIsRecording(true);
        setRecordingSeconds(0);
        recordingTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((sec) => sec + 1);
        }, 1000);
      };

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript || '';
        }
        speechRecTranscriptRef.current = combined.trim();
        if (combined.trim()) {
          setChatInput(combined.trim());
        }
      };

      recognition.onerror = (event) => {
        const code = event.error || 'unknown';
        cleanupRecordingStream();
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceNotice(
            'Microphone access is blocked in this browser/preview. Allow Microphone in site settings (or tap your phone keyboard mic) — Pet AI still replies aloud with voice & text!',
          );
        } else if (code !== 'aborted' && code !== 'no-speech') {
          setVoiceNotice(
            `Voice input paused (${code}). Tap Ask with Voice again or type your question below.`,
          );
        }
      };

      recognition.onend = () => {
        const finalText = speechRecTranscriptRef.current.trim();
        speechRecTranscriptRef.current = '';
        speechRecRef.current = null;
        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setRequestingMic(false);
        setIsRecording(false);
        setRecordingSeconds(0);
        if (finalText) {
          void sendQuestion(finalText);
        }
      };

      recognition.start();
      return true;
    } catch {
      speechRecRef.current = null;
      return false;
    }
  };

  const handleToggleVoiceRecording = async () => {
    if (transcribingVoice || sendingChat || requestingMic) return;

    // Stop active browser SpeechRecognition if running
    if (isRecording && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        cleanupRecordingStream();
      }
      return;
    }

    // Stop active MediaRecorder if running
    if (isRecording && mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupRecordingStream();
      }
      return;
    }

    stopVoicePlayback();
    setChatError('');
    setVoiceNotice('');
    setRequestingMic(true);

    // Prime an Audio element inside this user tap gesture so mobile autoplay works after reply
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }

    const canUseMediaRecorder = Boolean(
      navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined',
    );

    if (!canUseMediaRecorder) {
      if (startBrowserSpeechFallback()) return;
      setRequestingMic(false);
      setVoiceNotice(
        'Microphone recording is not available in this browser view. Type your question below (or use your phone keyboard mic) — Pet AI still replies aloud with voice & text!',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedMime = preferredTypes.find((t) => {
        try {
          return MediaRecorder.isTypeSupported(t);
        } catch {
          return false;
        }
      });

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
        const chunks = [...recordingChunksRef.current];
        cleanupRecordingStream();

        if (chunks.length === 0) {
          setVoiceNotice('No audio captured. Tap Ask with Voice, speak clearly, then tap Stop & Send.');
          return;
        }

        const audioBlob = new Blob(chunks, { type: mimeType });
        if (audioBlob.size < 250) {
          setVoiceNotice('Recording was very short. Tap Ask with Voice, ask your question, then tap Stop & Send.');
          return;
        }

        setTranscribingVoice(true);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await authedApiFetch('/api/pet-ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64,
              mimeType,
            }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok || !data.transcript) {
            if (res.status === 402) void onRefreshBilling();
            throw new Error(data.error || 'Could not understand that recording. Please try again.');
          }
          setTranscribingVoice(false);
          void sendQuestion(data.transcript);
        } catch (err) {
          setTranscribingVoice(false);
          setVoiceNotice(
            err instanceof Error ? err.message : 'Unable to transcribe your voice question.',
          );
        }
      };

      recorder.start(250);
      setRequestingMic(false);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((sec) => {
          if (sec >= 44) {
            try {
              recorder.stop();
            } catch {
              cleanupRecordingStream();
            }
            return 45;
          }
          return sec + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupRecordingStream();
      // If MediaRecorder/getUserMedia was rejected, try native browser speech recognition before showing notice
      const errName = err instanceof DOMException ? err.name : '';
      if (errName !== 'NotAllowedError' && startBrowserSpeechFallback()) {
        return;
      }
      const detail =
        errName === 'NotAllowedError'
          ? 'Microphone permission is blocked. Refresh the preview or allow Microphone access in your browser/app settings — or type below and Pet AI will still reply aloud with voice & text!'
          : errName === 'NotFoundError'
            ? 'No microphone was detected on this device. Type your question below — Pet AI will still reply aloud with voice & text!'
            : 'Could not start microphone in this window. Refresh the preview to enable mic permission, or type your question below — Pet AI still replies aloud with voice & text!';
      setVoiceNotice(detail);
    }
  };

  // Weight comparison math for the visual weight-control gauge
  const weightGauge = useMemo(() => {
    if (!identification || pet.weight <= 0) return null;
    // Normalize current weight into identification.baselineWeightUnit
    let current = pet.weight;
    if (pet.weightUnit !== identification.baselineWeightUnit) {
      current =
        identification.baselineWeightUnit === 'kg'
          ? Number((pet.weight * 0.453592).toFixed(2))
          : Number((pet.weight * 2.20462).toFixed(1));
    }
    const minW = Math.max(0.01, identification.baselineHealthyWeightMin);
    const maxW = Math.max(minW + 0.1, identification.baselineHealthyWeightMax);
    const span = maxW - minW;
    const scaleMin = Math.max(0, minW - span * 0.6);
    const scaleMax = maxW + span * 0.6;
    const pct = Math.min(100, Math.max(0, ((current - scaleMin) / (scaleMax - scaleMin)) * 100));
    const healthyStartPct = ((minW - scaleMin) / (scaleMax - scaleMin)) * 100;
    const healthyWidthPct = ((maxW - minW) / (scaleMax - scaleMin)) * 100;

    let statusText = 'Within healthy baseline';
    let statusClass = 'text-emerald-700';
    if (current < minW) {
      statusText = `${(minW - current).toFixed(1)} ${identification.baselineWeightUnit} below baseline`;
      statusClass = 'text-amber-700';
    } else if (current > maxW) {
      statusText = `${(current - maxW).toFixed(1)} ${identification.baselineWeightUnit} above baseline`;
      statusClass = 'text-red-700';
    }

    return {
      current,
      unit: identification.baselineWeightUnit,
      minW,
      maxW,
      pct,
      healthyStartPct,
      healthyWidthPct,
      statusText,
      statusClass,
    };
  }, [identification, pet.weight, pet.weightUnit]);

  const quickPrompts = [
    `What is the best daily food and portion size for ${pet.name}?`,
    `Build a safe weekly fitness & enrichment plan for ${pet.name}.`,
    `What early health warning signs should I watch for in a ${pet.breed || speciesDisplay}?`,
    `How do I keep ${pet.name} at a healthy weight?`,
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--species-ink)]">
            Pet Care Q&amp;A &amp; Guides
          </h1>
          <p className="text-sm text-[var(--species-muted)] mt-0.5">
            General pet-care information for {pet.name} · {pet.breed || speciesDisplay}
            {pet.weight > 0 ? ` · ${pet.weight} ${pet.weightUnit}` : ''}
          </p>
        </div>
        {onOpenWeightLog && (
          <button
            type="button"
            onClick={onOpenWeightLog}
            className="min-h-[48px] px-4 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center gap-2 hover:bg-[#FDE047]"
          >
            <Scale className="w-4 h-4" />
            Weight Log
          </button>
        )}
      </div>

      {/* Prominent General Pet-Care AI Disclaimer */}
      <div
        role="note"
        className="rounded-2xl bg-[#FEFCE8] border border-amber-300 px-4 py-3 text-sm text-[#111111] leading-relaxed flex items-start gap-2.5"
      >
        <AlertCircle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
        <div>
          <strong>General pet-care information only:</strong> AI can make mistakes and is{' '}
          <strong>not for medical diagnosis, medication dosing, weight measurement, or emergencies</strong>.
          {!adultMode && (
            <span>
              {' '}
              Supervised mode is active: adult medical notes and medications are excluded from AI
              context.
            </span>
          )}
        </div>
      </div>

      {/* 24-Hour Free Trial Countdown / Active $1.99/mo Plan / Paywall */}
      <PetAiPlanBanner
        billing={billing}
        billingLoading={billingLoading}
        activatingPayment={activatingPayment}
        checkoutOpened={checkoutOpened}
        liveRemainingMs={liveRemainingMs}
        startingCheckout={startingCheckout}
        checkoutUrl={checkoutUrl}
        portalUrl={portalUrl}
        billingError={billingError}
        billingNotice={billingNotice}
        onMarkCheckoutOpened={onMarkCheckoutOpened}
        onConfirmPaymentCompleted={onConfirmPaymentCompleted}
        onStartCheckout={onStartCheckout}
        onRefreshStatus={onRefreshBilling}
        onOpenPortal={onOpenBillingPortal}
        onOpenPaymentCoach={onOpenPaymentCoach}
      />

      {!aiLockedByBilling && (
      <>
      {/* 4-Way Functional Segmented Navigation (Ask AI Voice & Text first!) */}
      <div
        className="flex items-center gap-1 p-1 rounded-2xl border overflow-x-auto no-scrollbar w-full sm:w-fit"
        style={{ backgroundColor: 'var(--species-surface-subtle)', borderColor: 'var(--species-border)' }}
      >
        {(
          [
            { id: 'chat', label: 'Ask Care Q&A', icon: Mic },
            { id: 'plan', label: 'Food & Play', icon: Utensils },
            { id: 'photo', label: 'Breed Info Photo', icon: Camera },
            { id: 'videos', label: 'Videos', icon: Video },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[46px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#111111] text-[#FACC15] shadow-xs'
                  : 'text-[var(--species-muted)] hover:text-[var(--species-ink)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: FOOD & FITNESS PLAN */}
      {subTab === 'plan' && (
        <div className="space-y-5">
          <form
            onSubmit={handleGeneratePlan}
            className="bg-white rounded-3xl p-5 border space-y-4"
            style={{ borderColor: 'var(--species-border)' }}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ai-goal" className="block text-xs font-semibold text-[var(--species-muted)]">
                  Health &amp; Fitness Goal for {pet.name}
                </label>
                <input
                  id="ai-goal"
                  type="text"
                  maxLength={120}
                  value={planGoal}
                  onChange={(e) => setPlanGoal(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ai-diet" className="block text-xs font-semibold text-[var(--species-muted)]">
                  Dietary Preferences (optional)
                </label>
                <input
                  id="ai-diet"
                  type="text"
                  maxLength={120}
                  value={dietPref}
                  onChange={(e) => setDietPref(e.target.value)}
                  placeholder="e.g., Grain-free, sensitive stomach..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ai-zip" className="block text-xs font-semibold text-[var(--species-muted)]">
                  ZIP Code or City (for nearby pickup prices)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="ai-zip"
                    type="text"
                    maxLength={80}
                    value={shopLocation}
                    onChange={(e) => setShopLocation(e.target.value)}
                    placeholder="e.g., 90210 or Austin, TX"
                    className="flex-1 min-w-0 min-h-[46px] px-3 rounded-xl border border-black/15 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    title="Use my current location for nearby store pickup"
                    aria-label="Use my current location"
                    className="min-h-[46px] min-w-[46px] rounded-xl bg-[#FEF9C3] border border-black/15 text-[#111111] flex items-center justify-center hover:bg-[#FACC15] transition-colors shrink-0"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--species-muted)]">
                Uses {pet.name}’s species ({speciesDisplay}), age, weight, and finds lowest online &amp; nearby pickup prices.
              </p>
              <button
                type="submit"
                disabled={loadingPlan}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Sparkles className="w-4 h-4" />
                {loadingPlan ? 'Building Plan...' : plan ? 'Refresh Plan' : 'Generate Food & Fitness Plan'}
              </button>
            </div>

            {planError && (
              <div
                className="rounded-2xl p-3 bg-red-50 border border-red-200 flex items-center justify-between gap-3"
                role="alert"
              >
                <p className="text-xs text-red-800 font-semibold">{planError}</p>
                <button
                  type="button"
                  disabled={loadingPlan}
                  onClick={() => void handleGeneratePlan()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs font-bold shrink-0 hover:bg-red-800 disabled:opacity-60"
                >
                  Retry
                </button>
              </div>
            )}
          </form>

          {plan && (
            <div className="space-y-5">
              {/* Summary & Portion Banner */}
              <div
                className="rounded-3xl p-5 border space-y-3"
                style={{
                  backgroundColor: 'var(--species-accent-soft)',
                  borderColor: 'var(--species-border)',
                }}
              >
                <p className="text-sm leading-relaxed text-[var(--species-ink)] font-medium">
                  {plan.summary}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="bg-white rounded-2xl p-3.5 border border-black/8">
                    <p className="text-xs text-[var(--species-muted)]">Daily Portion / Calories</p>
                    <p className="font-display text-sm font-bold text-[var(--species-ink)] mt-1">
                      {plan.dailyPortionGuide}
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-3.5 border border-black/8">
                    <p className="text-xs text-[var(--species-muted)]">Feeding Rhythm</p>
                    <p className="font-display text-sm font-bold text-[var(--species-ink)] mt-1">
                      {plan.feedingSchedule}
                    </p>
                  </div>
                </div>
              </div>

              {/* Food Recommendations + Fitness Routine */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section
                  className="bg-white rounded-3xl p-5 border space-y-4"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[var(--species-ink)] flex items-center gap-2">
                      <Utensils className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
                      Food &amp; Lowest Prices
                    </h2>
                    <button
                      type="button"
                      disabled={loadingPrices}
                      onClick={() => {
                        const buyable = plan.foodRecommendations
                          .filter((f) => f.category !== 'avoid')
                          .map((f) => f.title);
                        void fetchLowestFoodPrices(buyable);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-[#FACC15] text-[#111111] border border-[#111111] text-[11px] font-extrabold inline-flex items-center gap-1.5 hover:bg-[#FDE047] disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingPrices ? 'animate-spin' : ''}`} />
                      {loadingPrices ? 'Finding Lowest Prices...' : 'Check Lowest Prices'}
                    </button>
                  </div>

                  {priceError && (
                    <p className="text-xs font-medium text-amber-800 bg-[#FEF9C3] px-3 py-2 rounded-xl border border-[#EAB308]/40">
                      {priceError}
                    </p>
                  )}

                  <div className="divide-y divide-black/8">
                    {plan.foodRecommendations.map((item, idx) => {
                      const priceMatch = foodPrices[item.title.toLowerCase()];
                      return (
                        <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                          <div className="space-y-1">
                            <p
                              className={`text-[11px] font-semibold ${
                                item.category === 'avoid'
                                  ? 'text-red-700'
                                  : 'text-[var(--species-accent-ink)]'
                              }`}
                            >
                              {FOOD_CATEGORY_LABELS[item.category]}
                            </p>
                            <h3 className="font-display text-sm font-bold text-[var(--species-ink)]">
                              {item.title}
                            </h3>
                            <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                              {item.whyItFits}
                            </p>
                            <p className="text-xs text-[var(--species-ink)] font-medium">
                              Serving tip: {item.servingTip}
                            </p>
                          </div>

                          {/* Lowest Online & Local Pickup Price Comparison */}
                          {item.category !== 'avoid' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              {loadingPrices && !priceMatch ? (
                                <div className="sm:col-span-2 rounded-xl bg-[#FEFCE8] border border-black/10 px-3 py-2 text-[11px] text-[#52524B] font-medium">
                                  Searching lowest online &amp; nearby pickup prices...
                                </div>
                              ) : priceMatch ? (
                                <>
                                  {priceMatch.bestOnline && (
                                    <a
                                      href={priceMatch.bestOnline.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rounded-xl bg-[#111111] text-white p-2.5 border border-[#111111] hover:border-[#FACC15] transition-colors flex flex-col justify-between gap-1"
                                    >
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span className="text-[10px] font-extrabold text-[#FACC15] inline-flex items-center gap-1">
                                          <ShoppingCart className="w-3 h-3" />
                                          Lowest Online
                                        </span>
                                        <span className="font-mono-num text-sm font-extrabold text-[#FACC15]">
                                          {priceMatch.bestOnline.priceText}
                                        </span>
                                      </div>
                                      <p className="text-xs font-bold text-white truncate">
                                        {priceMatch.bestOnline.retailer}
                                        {priceMatch.bestOnline.sizeOrUnit
                                          ? ` · ${priceMatch.bestOnline.sizeOrUnit}`
                                          : ''}
                                      </p>
                                      <p className="text-[10px] text-white/75 flex items-center justify-between gap-1">
                                        <span className="truncate">{priceMatch.bestOnline.note}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0 text-[#FACC15]" />
                                      </p>
                                    </a>
                                  )}
                                  {priceMatch.bestLocalPickup && (
                                    <a
                                      href={priceMatch.bestLocalPickup.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rounded-xl bg-[#FEF9C3] text-[#111111] p-2.5 border border-[#111111]/25 hover:border-[#111111] transition-colors flex flex-col justify-between gap-1"
                                    >
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span className="text-[10px] font-extrabold text-[#111111] inline-flex items-center gap-1">
                                          <MapPin className="w-3 h-3" />
                                          Pickup Nearby
                                        </span>
                                        <span className="font-mono-num text-sm font-extrabold text-[#111111]">
                                          {priceMatch.bestLocalPickup.priceText}
                                        </span>
                                      </div>
                                      <p className="text-xs font-bold text-[#111111] truncate">
                                        {priceMatch.bestLocalPickup.retailer}
                                        {priceMatch.bestLocalPickup.sizeOrUnit
                                          ? ` · ${priceMatch.bestLocalPickup.sizeOrUnit}`
                                          : ''}
                                      </p>
                                      <p className="text-[10px] text-[#52524B] flex items-center justify-between gap-1">
                                        <span className="truncate">{priceMatch.bestLocalPickup.note}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0 text-[#111111]" />
                                      </p>
                                    </a>
                                  )}
                                </>
                              ) : null}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section
                  className="bg-white rounded-3xl p-5 border space-y-4"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <h2 className="font-display text-base font-bold text-[var(--species-ink)] flex items-center gap-2">
                    <Dumbbell className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
                    Fitness &amp; Enrichment Routine
                  </h2>
                  <div className="divide-y divide-black/8">
                    {plan.fitnessRoutine.map((act, idx) => (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                        <p className="text-[11px] font-semibold text-[var(--species-muted)]">
                          {act.schedule} · {act.intensity}
                        </p>
                        <h3 className="font-display text-sm font-bold text-[var(--species-ink)]">
                          {act.activity}
                        </h3>
                        <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                          {act.benefit}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Health Watchpoints */}
              <section
                className="bg-white rounded-3xl p-5 border space-y-3"
                style={{ borderColor: 'var(--species-border)' }}
              >
                <h2 className="font-display text-base font-bold text-[var(--species-ink)] flex items-center gap-2">
                  <Activity className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
                  Health Watchpoints
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plan.healthWatchpoints.map((wp, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl space-y-1"
                      style={{ backgroundColor: 'var(--species-surface-subtle)' }}
                    >
                      <p
                        className={`text-[11px] font-semibold ${
                          wp.priority === 'vet_check'
                            ? 'text-red-700'
                            : wp.priority === 'monitor'
                              ? 'text-amber-700'
                              : 'text-[var(--species-accent-ink)]'
                        }`}
                      >
                        {wp.priority === 'vet_check'
                          ? 'Vet Priority'
                          : wp.priority === 'monitor'
                            ? 'Monitor Regularly'
                            : 'Routine Care'}
                      </p>
                      <p className="font-display text-sm font-bold text-[var(--species-ink)]">
                        {wp.topic}
                      </p>
                      <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                        {wp.guidance}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--species-muted)] pt-2 border-t border-black/8">
                  {plan.vetDisclaimer}
                </p>
              </section>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: GENERAL BREED / SPECIES PHOTO INFO (NOT WEIGHT MEASUREMENT) */}
      {subTab === 'photo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Upload Panel */}
          <section
            className="lg:col-span-5 bg-white rounded-3xl p-5 border space-y-4"
            style={{ borderColor: 'var(--species-border)' }}
          >
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-[var(--species-ink)] flex items-center gap-2">
                <Camera className="w-4 h-4" style={{ color: 'var(--species-accent)' }} />
                General Breed &amp; Species Photo Info
              </h2>
              <p className="text-sm text-[var(--species-muted)] leading-relaxed">
                Optional visual helper for general species or breed information. A photo cannot
                measure weight or diagnose health—use the{' '}
                {onOpenWeightLog ? (
                  <button
                    type="button"
                    onClick={onOpenWeightLog}
                    className="underline font-bold text-[#111111]"
                  >
                    Weight Log
                  </button>
                ) : (
                  'Weight Log'
                )}{' '}
                with a real scale to track {pet.name}’s measured weight.
              </p>
            </div>

            {photoPreview ? (
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-black/10 bg-black/5">
                <img
                  src={photoPreview}
                  alt="Pet photo for general breed information"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {(loadingPhoto || identifying) && (
                  <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 text-white p-4 text-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#FACC15]" />
                    <p className="text-sm font-extrabold text-[#FACC15]">
                      {loadingPhoto ? 'Preparing photo...' : `Looking up general breed info for ${pet.name}...`}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-black/15 flex flex-col items-center justify-center gap-3 text-center p-5 bg-[#FEFCE8]/60">
                <div className="w-12 h-12 rounded-2xl bg-[#111111] text-[#FACC15] flex items-center justify-center">
                  {loadingPhoto ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                </div>
                <div className="space-y-0.5">
                  <p className="font-display text-base font-bold text-[var(--species-ink)]">
                    {loadingPhoto ? 'Loading your pet photo...' : `Snap or Upload ${pet.name}’s Photo`}
                  </p>
                  <p className="text-sm text-[var(--species-muted)]">
                    General species &amp; breed info only — not a scale or veterinary exam
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loadingPhoto}
                    onClick={() => setCameraOpen(true)}
                    className="min-h-[48px] px-4 rounded-xl bg-[#FACC15] text-[#111111] border border-[#111111] text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-[#FDE047] transition-colors disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4" />
                    Take Live Photo
                  </button>
                  <label
                    htmlFor={photoUploadInputId}
                    className={`min-h-[48px] px-4 rounded-xl bg-white text-[#111111] border border-black/15 text-sm font-bold inline-flex items-center gap-1.5 hover:bg-black/5 transition-colors cursor-pointer ${
                      loadingPhoto ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    {loadingPhoto ? 'Loading...' : 'Upload Photo'}
                  </label>
                </div>
              </div>
            )}

            <input
              id={photoUploadInputId}
              type="file"
              accept="image/*"
              onChange={handleSelectPhoto}
              className="sr-only"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingPhoto}
                onClick={() => setCameraOpen(true)}
                className="min-h-[48px] px-3.5 rounded-xl bg-[#FACC15] text-[#111111] border border-[#111111] text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-[#FDE047] whitespace-nowrap transition-colors disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
                {photoPreview ? 'Retake' : 'Take Photo'}
              </button>
              <label
                htmlFor={photoUploadInputId}
                className={`min-h-[48px] px-3.5 rounded-xl border border-black/15 bg-white text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 whitespace-nowrap cursor-pointer ${
                  loadingPhoto ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-4 h-4" />
                {loadingPhoto ? 'Loading...' : 'Upload'}
              </label>
              <button
                type="button"
                disabled={!photoPreview || identifying || loadingPhoto}
                onClick={handleAnalyzePhoto}
                className="flex-1 min-w-[170px] min-h-[48px] px-4 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Sparkles className="w-4 h-4" />
                {identifying ? 'Analyzing Photo...' : identification ? 'Re-Check Photo Info' : 'Get General Breed Info'}
              </button>
            </div>

            {idError && (
              <div
                className="rounded-2xl p-3 bg-red-50 border border-red-200 flex items-center justify-between gap-3"
                role="alert"
              >
                <p className="text-sm text-red-800 font-semibold">{idError}</p>
                {photoPreview && (
                  <button
                    type="button"
                    disabled={identifying}
                    onClick={() => void analyzePhotoData(photoPreview, photoMime)}
                    className="min-h-[48px] px-3.5 rounded-xl bg-red-700 text-white text-sm font-bold shrink-0 hover:bg-red-800 disabled:opacity-60"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </section>

          {/* General Visual Breed Info Result */}
          <section
            className="lg:col-span-7 bg-white rounded-3xl p-5 border space-y-5"
            style={{ borderColor: 'var(--species-border)' }}
          >
            {!identification ? (
              <div className="py-10 text-center space-y-2.5">
                <Scale className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
                <h3 className="font-display text-lg font-bold text-[var(--species-ink)]">
                  General Breed Information Helper
                </h3>
                <p className="text-sm text-[var(--species-muted)] max-w-md mx-auto leading-relaxed">
                  Upload a photo for general breed guesses and care traits. AI photo results can be
                  wrong and never establish a healthy weight—always weigh {pet.name} on a scale and
                  ask your veterinarian.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--species-accent-ink)]">
                      Identified Species:{' '}
                      {getSpeciesDisplayName(
                        identification.detectedSpecies,
                        identification.customSpeciesName,
                      )}
                    </p>
                    <h3 className="font-display text-xl font-extrabold text-[var(--species-ink)] mt-0.5">
                      {identification.likelyBreed}
                    </h3>
                    <p className="text-xs text-[var(--species-muted)] mt-0.5">
                      {identification.confidenceNote}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={appliedBaseline}
                    onClick={async () => {
                      await onApplyPhotoBaseline(pet, identification);
                      setAppliedBaseline(true);
                    }}
                    className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-70"
                    style={{ backgroundColor: 'var(--species-accent)' }}
                  >
                    <Check className="w-4 h-4" />
                    {appliedBaseline ? 'Saved to Profile' : `Save to ${pet.name}’s Profile`}
                  </button>
                </div>

                {/* Weight Control Baseline Visual Bar */}
                <div
                  className="rounded-2xl p-4 space-y-3"
                  style={{ backgroundColor: 'var(--species-surface-subtle)' }}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs text-[var(--species-muted)]">
                        Healthy Adult Baseline Range
                      </p>
                      <p className="font-mono-num text-lg font-bold text-[var(--species-ink)]">
                        {identification.baselineHealthyWeightMin} –{' '}
                        {identification.baselineHealthyWeightMax}{' '}
                        {identification.baselineWeightUnit}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[var(--species-muted)]">Visual Body Condition</p>
                      <p
                        className={`text-sm font-bold ${
                          BODY_CONDITION_LABELS[identification.visualBodyCondition].toneClass
                        }`}
                      >
                        {BODY_CONDITION_LABELS[identification.visualBodyCondition].label}
                      </p>
                    </div>
                  </div>

                  {weightGauge && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-[var(--species-ink)]">
                          {pet.name} today: {weightGauge.current} {weightGauge.unit}
                        </span>
                        <span className={`font-semibold ${weightGauge.statusClass}`}>
                          {weightGauge.statusText}
                        </span>
                      </div>
                      <div className="relative h-3 rounded-full bg-black/10 overflow-hidden">
                        {/* Healthy baseline target zone */}
                        <div
                          className="absolute inset-y-0 rounded-full opacity-35"
                          style={{
                            left: `${weightGauge.healthyStartPct}%`,
                            width: `${weightGauge.healthyWidthPct}%`,
                            backgroundColor: 'var(--species-accent)',
                          }}
                        />
                        {/* Current weight marker */}
                        <div
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm"
                          style={{
                            left: `${weightGauge.pct}%`,
                            backgroundColor: 'var(--species-accent)',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-[var(--species-ink)] leading-relaxed">
                    {identification.weightComparisonAdvice}
                  </p>
                </div>

                {/* Body Condition & Key Traits */}
                <div className="space-y-2">
                  <h4 className="font-display text-sm font-bold text-[var(--species-ink)]">
                    Visual Assessment &amp; Traits
                  </h4>
                  <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                    {identification.bodyConditionSummary}
                  </p>
                  {identification.keyTraits.length > 0 && (
                    <p className="text-xs text-[var(--species-ink)]">
                      {identification.keyTraits.join(' · ')}
                    </p>
                  )}
                </div>

                {/* Weight Control Baseline Tips */}
                {identification.careBaselineTips.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-black/8">
                    <h4 className="font-display text-sm font-bold text-[var(--species-ink)]">
                      Weight Control &amp; Baseline Tips
                    </h4>
                    <ul className="space-y-1.5 text-xs text-[var(--species-muted)] list-disc pl-4">
                      {identification.careBaselineTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: SPECIES & BREED YOUTUBE VIDEO LIBRARY */}
      {subTab === 'videos' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {VIDEO_TOPICS.map((t) => {
                const active = videoTopic === t.query;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setVideoTopic(t.query);
                      void fetchVideosForPet(t.query);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--species-accent)' : '#FFFFFF',
                      color: active ? '#FFFFFF' : 'var(--species-ink)',
                      borderColor: active ? 'var(--species-accent)' : 'var(--species-border)',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={loadingVideos}
              onClick={() => void fetchVideosForPet(videoTopic)}
              className="min-h-[42px] px-3.5 rounded-xl border bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 disabled:opacity-50"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingVideos ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {videoError && (
            <div
              className="rounded-2xl p-3.5 bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3"
              role="alert"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {videoError}
              </span>
              <button
                type="button"
                disabled={loadingVideos}
                onClick={() => void fetchVideosForPet(videoTopic)}
                className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs font-bold shrink-0 hover:bg-red-800 disabled:opacity-60"
              >
                Retry
              </button>
            </div>
          )}

          {loadingVideos ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-3xl p-4 border space-y-3 animate-pulse"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <div className="aspect-video rounded-2xl bg-black/8" />
                  <div className="h-4 w-3/4 rounded bg-black/8" />
                  <div className="h-3 w-1/2 rounded bg-black/6" />
                </div>
              ))}
            </div>
          ) : videos.length === 0 ? (
            <div
              className="bg-white rounded-3xl p-8 border text-center space-y-3"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <Video className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
              <p className="font-display text-base font-bold text-[var(--species-ink)]">
                Curated YouTube Library for {pet.breed || speciesDisplay}
              </p>
              <button
                type="button"
                onClick={() => void fetchVideosForPet(videoTopic)}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                Load Popular Care Videos
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {videos.map((v, idx) => (
                <article
                  key={`${v.videoId || idx}_${v.title}`}
                  className="bg-white rounded-3xl border overflow-hidden flex flex-col justify-between"
                  style={{ borderColor: 'var(--species-border)' }}
                >
                  <div>
                    {v.videoId ? (
                      <button
                        type="button"
                        onClick={() => setPlayingVideo(v)}
                        className="relative w-full aspect-video bg-slate-900 overflow-hidden group block text-left"
                        aria-label={`Play ${v.title}`}
                      >
                        <img
                          src={`https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`}
                          alt={v.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                          <span
                            className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg"
                            style={{ backgroundColor: 'var(--species-accent)' }}
                          >
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div
                        className="w-full aspect-video flex flex-col items-center justify-center p-4 text-center"
                        style={{ backgroundColor: 'var(--species-accent-soft)' }}
                      >
                        <Video className="w-8 h-8 mb-2" style={{ color: 'var(--species-accent)' }} />
                        <span className="text-xs font-semibold" style={{ color: 'var(--species-accent-ink)' }}>
                          {v.category}
                        </span>
                      </div>
                    )}

                    <div className="p-4 space-y-1.5">
                      <p className="text-[11px] font-semibold text-[var(--species-accent-ink)]">
                        {v.category} · {v.channel}
                      </p>
                      <h3 className="font-display text-sm font-bold text-[var(--species-ink)] leading-snug line-clamp-2">
                        {v.title}
                      </h3>
                      <p className="text-xs text-[var(--species-muted)] leading-relaxed line-clamp-2">
                        {v.summary}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2">
                    {v.videoId ? (
                      <button
                        type="button"
                        onClick={() => setPlayingVideo(v)}
                        className="flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                        style={{ backgroundColor: 'var(--species-accent)' }}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Watch Here
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void openYouTubeExternally(v)}
                      className={`${
                        v.videoId ? '' : 'flex-1'
                      } min-h-[42px] px-3.5 rounded-xl border border-black/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/5 whitespace-nowrap`}
                    >
                      YouTube
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 1 (DEFAULT): ASK PET AI — VOICE & TEXT ADVISOR */}
      {subTab === 'chat' && (
        <section
          className="bg-white rounded-3xl border overflow-hidden flex flex-col shadow-xs"
          style={{ borderColor: 'var(--species-border)' }}
        >
          {/* Voice + Text Control Header */}
          <div className="bg-[#111111] text-white px-4 py-3.5 border-b-2 border-[#FACC15] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                  isRecording
                    ? 'bg-red-500 text-white animate-pulse'
                    : speakingMsgId
                      ? 'bg-emerald-400 text-[#111111] animate-pulse'
                      : 'bg-[#FACC15] text-[#111111]'
                }`}
              >
                {isRecording ? (
                  <Mic className="w-5 h-5" />
                ) : speakingMsgId ? (
                  <Volume2 className="w-5 h-5" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold text-white leading-tight truncate">
                  Ask PET411 AI · Voice &amp; Text
                </p>
                <p className="text-[11px] text-white/75 truncate mt-0.5">
                  {isRecording
                    ? `Listening (${recordingSeconds}s) — tap stop to send your question`
                    : transcribingVoice
                      ? 'Transcribing your voice question...'
                      : loadingAudioMsgId
                        ? 'Preparing voice reply...'
                        : speakingMsgId
                          ? `Speaking reply for ${pet.name}...`
                          : `Ask by voice or text — he replies aloud & in text for ${pet.name}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {speakingMsgId && (
                <button
                  type="button"
                  onClick={stopVoicePlayback}
                  className="min-h-[38px] px-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Voice
                </button>
              )}

              <button
                type="button"
                onClick={toggleVoiceReply}
                aria-pressed={voiceReplyEnabled}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                  voiceReplyEnabled
                    ? 'bg-[#FACC15] text-[#111111] hover:bg-[#FDE047]'
                    : 'bg-white/12 text-white/80 hover:bg-white/20'
                }`}
              >
                {voiceReplyEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    Voice Reply: ON
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    Voice Reply: OFF
                  </>
                )}
              </button>

              <label className="sr-only" htmlFor="pet411-ai-voice-select">
                Choose Pet AI voice
              </label>
              <select
                id="pet411-ai-voice-select"
                value={selectedVoice}
                onChange={(e) => handleChangeVoice(e.target.value as AiVoiceId)}
                className="min-h-[38px] px-2.5 rounded-xl bg-white/12 text-white text-xs font-semibold border border-white/20 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
              >
                {AI_VOICE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="text-[#111111] bg-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Always-visible Live Recording or Mic Notice Banner right under Header */}
          {isRecording && (
            <div className="bg-red-600 text-white px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping shrink-0" />
                Listening ({recordingSeconds}s)... Speak your question now
              </div>
              <button
                type="button"
                onClick={() => void handleToggleVoiceRecording()}
                className="min-h-[34px] px-3 rounded-xl bg-white text-red-700 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop &amp; Send
              </button>
            </div>
          )}

          {voiceNotice && (
            <div
              className="bg-[#FEF9C3] border-b border-[#EAB308]/50 px-4 py-2.5 text-xs font-semibold text-[#111111] flex items-start gap-2"
              role="status"
            >
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{voiceNotice}</span>
            </div>
          )}

          {/* Conversation Feed */}
          <div
            ref={chatScrollRef}
            className="p-5 space-y-4 min-h-[320px] max-h-[520px] overflow-y-auto"
          >
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FEF9C3] border border-[#111111]/15 p-4">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-[#111111]">
                      Ready for {pet.name} ({pet.breed || speciesDisplay})
                    </p>
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-[#111111]">
                      Tap the Mic or type any question — he’ll answer with voice &amp; text
                    </h2>
                  </div>
                  <button
                    type="button"
                    disabled={transcribingVoice || sendingChat || requestingMic}
                    onClick={() => void handleToggleVoiceRecording()}
                    className={`min-h-[46px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 shrink-0 transition-colors disabled:opacity-60 ${
                      isRecording
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-[#111111] text-[#FACC15] hover:bg-[#262626]'
                    }`}
                  >
                    {requestingMic ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Connecting Mic...
                      </>
                    ) : isRecording ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        Stop &amp; Send ({recordingSeconds}s)
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        Ask with Voice
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {quickPrompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sendingChat || transcribingVoice}
                      onClick={() => void sendQuestion(q)}
                      className="text-left p-3.5 rounded-2xl border text-xs font-semibold text-[var(--species-ink)] hover:bg-[#FEFCE8] transition-colors min-h-[56px] flex items-center justify-between gap-2 disabled:opacity-50"
                      style={{ borderColor: 'var(--species-border)' }}
                    >
                      <span>{q}</span>
                      <Volume2 className="w-3.5 h-3.5 text-[#52524B] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isSpeakingThis = speakingMsgId === msg.id;
                const isLoadingThis = loadingAudioMsgId === msg.id;
                const isAutoplayBlocked = autoplayBlockedMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#111111] text-white'
                          : 'bg-[#FEFCE8] text-[#111111] border border-black/10'
                      }`}
                    >
                      {msg.text}

                      <div
                        className={`mt-2.5 pt-2 border-t flex flex-wrap items-center justify-between gap-2 ${
                          msg.role === 'user' ? 'border-white/15' : 'border-black/10'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold ${
                            msg.role === 'user' ? 'text-white/75' : 'text-[#52524B]'
                          }`}
                        >
                          {msg.role === 'user' ? 'You' : 'PET411 AI'} · {msg.timestamp}
                        </span>

                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            disabled={isLoadingThis}
                            onClick={() =>
                              void speakMessage(msg.id, msg.text, msg.audioUrl, msg.voice)
                            }
                            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
                              isSpeakingThis
                                ? 'bg-[#111111] text-[#FACC15]'
                                : isAutoplayBlocked
                                  ? 'bg-[#FACC15] text-[#111111] border border-[#111111]'
                                  : 'bg-white text-[#111111] border border-black/15 hover:bg-[#FEF9C3]'
                            }`}
                          >
                            {isLoadingThis ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Preparing Voice...
                              </>
                            ) : isSpeakingThis ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                Speaking · Stop
                              </>
                            ) : isAutoplayBlocked ? (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Tap to Hear Voice
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                {msg.audioUrl && msg.voice === selectedVoice
                                  ? 'Replay Voice'
                                  : 'Play Voice'}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {transcribingVoice && (
              <div className="inline-flex items-center gap-2 text-xs text-[#111111] font-bold bg-[#FEF9C3] px-3.5 py-2 rounded-xl border border-[#111111]/15">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Listening to your question...
              </div>
            )}

            {sendingChat && (
              <div className="inline-flex items-center gap-2 text-xs text-[var(--species-muted)] font-semibold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                PET411 AI is preparing {pet.name}’s answer...
              </div>
            )}

            {chatError && (
              <div
                className="rounded-2xl p-3 bg-red-50 border border-red-200 flex items-center justify-between gap-3"
                role="alert"
              >
                <p className="text-xs text-red-800 font-semibold">{chatError}</p>
                {lastFailedQuestion && (
                  <button
                    type="button"
                    disabled={sendingChat}
                    onClick={() => void sendQuestion(lastFailedQuestion)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs font-bold shrink-0 hover:bg-red-800 disabled:opacity-60"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Voice + Text Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(chatInput);
            }}
            className="p-3.5 border-t border-black/10 flex items-center gap-2 bg-white"
          >
            <button
              type="button"
              disabled={transcribingVoice || sendingChat || requestingMic}
              onClick={() => void handleToggleVoiceRecording()}
              aria-label={isRecording ? 'Stop voice recording and send' : 'Ask question with your voice'}
              title={isRecording ? 'Stop and send voice question' : 'Tap to speak your question'}
              className={`min-h-[46px] px-3.5 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50 ${
                isRecording
                  ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                  : 'bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] border border-[#111111]'
              }`}
            >
              {transcribingVoice || requestingMic ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono-num">{recordingSeconds}s</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span className="hidden sm:inline">Speak</span>
                </>
              )}
            </button>

            <input
              type="text"
              value={chatInput}
              maxLength={1500}
              disabled={isRecording || transcribingVoice}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                isRecording
                  ? 'Recording your voice question... tap stop to send'
                  : `Ask about ${pet.name}'s food, health, training, or care...`
              }
              className="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl border border-black/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#FACC15] disabled:bg-black/5"
            />

            <button
              type="submit"
              disabled={!chatInput.trim() || sendingChat || isRecording || transcribingVoice}
              aria-label="Send question"
              className="min-h-[46px] min-w-[46px] px-4 rounded-xl bg-[#111111] hover:bg-[#262626] text-[#FACC15] font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline text-sm">Ask</span>
            </button>
          </form>
        </section>
      )}

      {/* Embedded YouTube Player Sheet */}
      <BottomSheet
        open={Boolean(playingVideo)}
        onClose={() => setPlayingVideo(null)}
        title={playingVideo?.title ?? 'Pet Care Video'}
        subtitle={playingVideo ? `${playingVideo.channel} · ${playingVideo.category}` : undefined}
        maxWidthClass="lg:max-w-3xl"
        footer={
          playingVideo ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-[var(--species-muted)] truncate">{playingVideo.summary}</p>
              <button
                type="button"
                onClick={() => void openYouTubeExternally(playingVideo)}
                className="min-h-[44px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                Open in YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : undefined
        }
      >
        {playingVideo?.videoId && (
          <div className="space-y-2.5">
            <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
              <iframe
                src={getYouTubeEmbedUrl(playingVideo.videoId)}
                title={playingVideo.title}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
            <p className="text-[11px] text-[var(--species-muted)] text-center">
              If a video creator disabled in-app playback, tap <strong className="text-[var(--species-ink)]">Open in YouTube</strong> below.
            </p>
          </div>
        )}
      </BottomSheet>
      </>
      )}

      {/* Live Pet Camera Modal */}
      <PetCameraModal
        open={cameraOpen}
        title={`Take a Photo of ${pet.name}`}
        subtitle="Capture a full-body or side photo to check breed and healthy weight range"
        onClose={() => setCameraOpen(false)}
        onCapture={loadPhotoFile}
      />
    </div>
  );
}
