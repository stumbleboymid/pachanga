import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: any;
  }
}

type Props = {
  videoId: string;
  title: string;
  onEnded?: () => void;
  onError?: () => void;
  onTimeUpdate?: (currentTime: number) => void;
  onStateChange?: (state: 'PLAYING' | 'PAUSED' | 'STOPPED') => void;
};

export const YouTubePlayer: React.FC<Props> = ({ videoId, title, onEnded, onError, onTimeUpdate, onStateChange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const isReadyRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(false);
  const playStartTimeRef = useRef<number>(0);
  const lastValidTimeRef = useRef<number>(0);

  useEffect(() => {
    let timeInterval: any = null;

    timeInterval = setInterval(() => {
      if (!isReadyRef.current || !playerRef.current) return;

      if (isPlayingRef.current) {
        let time = 0;
        try {
          if (typeof playerRef.current.getCurrentTime === 'function') {
            time = playerRef.current.getCurrentTime();
          }
        } catch (e) {}

        if (typeof time === 'number' && time > 0 && !isNaN(time)) {
          lastValidTimeRef.current = time;
          playStartTimeRef.current = performance.now();
        } else {
          // Fallback timer using performance.now() if getCurrentTime() returns 0 or fails despite being PLAYING
          const elapsedSincePlay = (performance.now() - playStartTimeRef.current) / 1000;
          time = Math.max(0.1, lastValidTimeRef.current + elapsedSincePlay);
        }

        if (onTimeUpdate) {
          onTimeUpdate(time);
        }
      }
    }, 50);

    return () => {
      if (timeInterval) clearInterval(timeInterval);
    };
  }, [onTimeUpdate, videoId]);

  useEffect(() => {
    // Inject API script if not present
    if (!window.YT) {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
    }

    const initPlayer = () => {
      if (!containerRef.current) return;

      // If player already exists, simply load the new video ID smoothly
      if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
        try {
          isReadyRef.current = false;
          isPlayingRef.current = false;
          lastValidTimeRef.current = 0;
          playStartTimeRef.current = performance.now();
          playerRef.current.loadVideoById({ videoId });
          return;
        } catch (e) {
          console.warn('loadVideoById failed, re-initializing iframe:', e);
        }
      }

      containerRef.current.innerHTML = '<div id="yt-player-iframe" class="w-full h-full"></div>';

      try {
        isReadyRef.current = false;
        isPlayingRef.current = false;
        lastValidTimeRef.current = 0;
        playStartTimeRef.current = performance.now();

        playerRef.current = new window.YT.Player('yt-player-iframe', {
          height: '100%',
          width: '100%',
          videoId: videoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            enablejsapi: 1,
            origin: window.location.origin,
            playsinline: 1,
          },
          events: {
            onReady: (event: any) => {
              isReadyRef.current = true;
              try {
                if (event.target && typeof event.target.playVideo === 'function') {
                  event.target.playVideo();
                }
              } catch (e) {}
            },
            onStateChange: (event: any) => {
              const isPlayingState = event.data === 1 || (window.YT && window.YT.PlayerState && event.data === window.YT.PlayerState.PLAYING);
              const isPausedState = event.data === 2 || (window.YT && window.YT.PlayerState && event.data === window.YT.PlayerState.PAUSED);
              const isEndedState = event.data === 0 || (window.YT && window.YT.PlayerState && event.data === window.YT.PlayerState.ENDED);

              if (isPlayingState) {
                isPlayingRef.current = true;
                playStartTimeRef.current = performance.now();
                try {
                  const t = playerRef.current?.getCurrentTime();
                  if (typeof t === 'number' && t > 0) {
                    lastValidTimeRef.current = t;
                  }
                } catch (e) {}
                if (onStateChange) onStateChange('PLAYING');
              } else if (isPausedState) {
                isPlayingRef.current = false;
                if (onStateChange) onStateChange('PAUSED');
              } else if (isEndedState || event.data === -1) {
                isPlayingRef.current = false;
                if (event.data === 0 && onEnded) onEnded();
                if (onStateChange) onStateChange('STOPPED');
              }
            },
            onError: (err: any) => {
              console.warn('YouTube Player API Error code:', err?.data);
              if (onError) onError();
            },
          },
        });
      } catch (err) {
        console.error('Failed to instantiate YT Player:', err);
      }
    };

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      window.onYouTubeIframeAPIReady = () => {
        initPlayer();
      };

      const timer = setInterval(() => {
        if (window.YT && window.YT.Player) {
          clearInterval(timer);
          initPlayer();
        }
      }, 250);

      return () => clearInterval(timer);
    }

    return () => {
      if (playerRef.current && playerRef.current.destroy) {
        try {
          playerRef.current.destroy();
        } catch (e) {}
      }
    };
  }, [videoId]);

  return (
    <div className="relative w-full h-full bg-black overflow-hidden flex items-center justify-center">
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
