"use client";

import { ExternalLink, Map, Maximize2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const mapUrl = "/factory-map/index.html";

export function ServerMap() {
  const frameRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  // iPhone Safari has no element fullscreen, so the map covers the screen itself;
  // where the browser allows it, real fullscreen is used on top of that.
  const open = useCallback(() => {
    setFull(true);
    window.history.pushState({ factoryMapFull: true }, "");
    const element = frameRef.current;
    if (document.fullscreenEnabled && element?.requestFullscreen) {
      element.requestFullscreen().catch(() => undefined);
    }
  }, []);
  const close = useCallback(() => {
    if (window.history.state?.factoryMapFull) window.history.back();
    else setFull(false);
  }, []);

  useEffect(() => {
    if (!full) return;
    const onPop = () => setFull(false);
    const onFullscreen = () => {
      if (!document.fullscreenElement) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("keydown", onKey);
    document.documentElement.classList.add("map-locked");
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("map-locked");
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [full, close]);

  return (
    <Card className="factory-map-card">
      <CardHeader>
        <div>
          <CardTitle><Map size={17} />나우비스</CardTitle>
          <p className="section-caption">
            최신 저장을 바탕으로 만든 지도입니다. 확대하면 건물과 지형을 자세히 볼 수 있습니다.
          </p>
        </div>
        <div className="factory-map-actions">
          <Badge variant="outline">스냅샷 지도</Badge>
          <a href={mapUrl} target="_blank" rel="noreferrer" className="factory-map-link">
            새 탭 <ExternalLink size={14} />
          </a>
          <Button type="button" size="sm" onClick={open} className="factory-map-full-button">
            <Maximize2 size={14} /> 전체 화면
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div ref={frameRef} className={full ? "factory-map-stage is-full" : "factory-map-stage"}>
          <iframe
            src={mapUrl}
            title="나우비스 공장 지도 — 확대 및 이동"
            className="factory-map-frame"
            allowFullScreen
            referrerPolicy="no-referrer"
            onLoad={(event) => {
              // The viewer is a full-window app; on narrow frames its status bar overflows
              // and shifts the map sideways. Same origin via the /factory-map rewrite.
              try {
                const root = event.currentTarget.contentDocument?.documentElement;
                if (root) {
                  root.style.overflow = "hidden";
                  root.scrollLeft = 0;
                }
              } catch {
                /* cross-origin preview: leave the viewer as it is */
              }
            }}
          />
          {full ? (
            <button type="button" className="factory-map-close" onClick={close} aria-label="전체 화면 닫기">
              <X size={18} /> 닫기
            </button>
          ) : (
            <button type="button" className="factory-map-tap" onClick={open} aria-label="지도를 전체 화면으로 열기">
              <Maximize2 size={16} /> 눌러서 전체 화면
            </button>
          )}
        </div>
        <p className="factory-map-caption">
          매일 새벽 3시, 접속자가 없을 때 지도를 갱신합니다. 새 지도 생성 중에도 이전 지도를 볼 수 있습니다.
        </p>
      </CardContent>
    </Card>
  );
}
