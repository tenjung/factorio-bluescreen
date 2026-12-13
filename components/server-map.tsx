"use client";

import { ExternalLink, Info, LoaderCircle, Map, Maximize2, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const generationEndpoint = "/api/server-status?view=map-generation";
const mapUrl = "/factory-map/index.html";

export function ServerMap({ canGenerate = false }: { canGenerate?: boolean }) {
  const [dialog, setDialog] = useState(false);
  const [draft, setDraft] = useState("");
  const [password, setPassword] = useState("");
  const [generationRevision, setGenerationRevision] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [mapSrc, setMapSrc] = useState(mapUrl);

  useEffect(() => {
    if (!password) return;
    const controller = new AbortController();
    async function observe() {
      // SSE reconnects after the proxy's stream window; it never polls the game.
      while (!controller.signal.aborted) {
        const response = await fetch(`${generationEndpoint}&stream=1`, {
          headers: { "x-settings-password": password }, cache: "no-store", signal: controller.signal,
        });
        if (!response.ok || !response.body) throw new Error("Status stream unavailable");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            buffer += decoder.decode(chunk.value, { stream: true });
            let boundary;
            while ((boundary = buffer.indexOf("\n\n")) !== -1) {
              const event = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              const data = event.split("\n").find(line => line.startsWith("data: "));
              if (!data) continue;
              const job = JSON.parse(data.slice(6));
              if (controller.signal.aborted) return;
              setMessage(job.message);
              setGenerating(job.state === "running");
              if (job.state !== "running") {
                if (job.state === "succeeded") setMapSrc(`${mapUrl}?generated=${Date.now()}`);
                return;
              }
            }
          }
        } finally { await reader.cancel(); }
      }
    }
    observe().catch(() => {
      if (!controller.signal.aborted) {
        setGenerating(false);
        setMessage("진행 상태 연결이 끊겼습니다. 생성 상태 확인 버튼으로 다시 확인해 주세요.");
      }
    });
    return () => controller.abort();
  }, [password, generationRevision]);

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGenerating(true);
    setMessage("");
    try {
      const response = await fetch(generationEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json", "x-settings-password": draft },
        body: JSON.stringify({ action: "generate" }),
      });
      if (!response.ok) {
        setMessage(response.status === 401 ? "관리자 비밀번호를 확인해 주세요." : response.status === 409
          ? "이미 지도 생성이나 다른 서버 작업이 진행 중입니다." : "지도 생성 요청을 보내지 못했습니다.");
        setGenerating(false);
        return;
      }
      setPassword(draft);
      setGenerationRevision(value => value + 1);
      setDialog(false);
    } catch {
      setGenerating(false);
      setMessage("요청 결과를 확인하지 못했습니다. 진행 상태를 확인한 후 다시 시도해 주세요.");
    }
  }

  const frameRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // The viewer is a full-window app. In a narrow frame something inside it scrolls the
  // page sideways after loading, cutting off its left controls; undo that scroll whenever
  // it happens. Same origin through the /factory-map rewrite.
  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    let view: Window | null = null;
    const straighten = () => {
      if (view && view.scrollX !== 0) view.scrollTo(0, view.scrollY);
    };
    const attach = () => {
      try {
        view?.removeEventListener("scroll", straighten);
        view = frame.contentWindow;
        if (!view?.document?.documentElement) return;
        view.document.documentElement.style.overflow = "hidden";
        view.addEventListener("scroll", straighten);
        straighten();
      } catch {
        view = null; // not same-origin (local preview): leave it alone
      }
    };
    frame.addEventListener("load", attach);
    if (frame.contentDocument?.readyState === "complete") attach();
    return () => {
      frame.removeEventListener("load", attach);
      try {
        view?.removeEventListener("scroll", straighten);
      } catch {
        /* frame already gone */
      }
    };
  }, []);
  const [full, setFull] = useState(false);
  const showInformation = useRef<() => void>(() => {});

  // The viewer is served through our same-origin rewrite. Keep this display-only
  // behavior here so newly generated snapshots inherit it without renderer changes.
  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame || !full) return;
    let detach = () => {};
    const attach = () => {
      detach();
      const doc = frame.contentDocument;
      const status = doc?.getElementById("statusbar");
      const map = doc?.getElementById("map");
      if (!doc || !status || !map) return;

      const style = doc.createElement("style");
      style.textContent = `
        #statusbar { transition: opacity 300ms ease, visibility 300ms; }
        #statusbar.factory-info-hidden { opacity: 0; visibility: hidden; pointer-events: none; }
        @media (prefers-reduced-motion: reduce) { #statusbar { transition: none; } }
      `;
      doc.head.append(style);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const hide = () => {
        clearTimeout(timer);
        status.classList.add("factory-info-hidden");
        status.inert = true;
        status.setAttribute("aria-hidden", "true");
      };
      const show = () => {
        clearTimeout(timer);
        status.classList.remove("factory-info-hidden");
        status.inert = false;
        status.removeAttribute("aria-hidden");
        // A snapshot may still be loading when fullscreen is opened.
        if (!status.hidden) timer = setTimeout(hide, 3000);
      };
      const onMove = (event: PointerEvent) => {
        if (event.buttons || event.pointerType === "touch") hide();
      };
      const onKey = (event: KeyboardEvent) => {
        if (["+", "-", "=", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) hide();
      };
      const observer = new MutationObserver(show);
      observer.observe(status, { attributes: true, attributeFilter: ["hidden"] });
      map.addEventListener("pointermove", onMove, { passive: true });
      map.addEventListener("touchmove", hide, { passive: true });
      map.addEventListener("wheel", hide, { passive: true });
      map.addEventListener("click", hide, true); // Includes zoom controls that stop bubbling.
      map.addEventListener("keydown", onKey);
      showInformation.current = show;
      show();
      detach = () => {
        clearTimeout(timer);
        observer.disconnect();
        map.removeEventListener("pointermove", onMove);
        map.removeEventListener("touchmove", hide);
        map.removeEventListener("wheel", hide);
        map.removeEventListener("click", hide, true);
        map.removeEventListener("keydown", onKey);
        status.classList.remove("factory-info-hidden");
        status.inert = false;
        status.removeAttribute("aria-hidden");
        style.remove();
        showInformation.current = () => {};
      };
    };
    frame.addEventListener("load", attach);
    if (frame.contentDocument?.readyState === "complete") attach();
    return () => {
      frame.removeEventListener("load", attach);
      detach();
    };
  }, [full]);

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
          {canGenerate && <Button type="button" size="sm" variant="outline" disabled={generating} onClick={() => { setMessage(""); setDialog(true); }}>
            {generating ? <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" /> : (
              <span className="factory-map-generate-icon" aria-hidden="true"><Map size={14} /><Plus size={9} /></span>
            )}
            {generating ? "지도 생성 중…" : "지금 지도 생성"}
          </Button>}
          {canGenerate && password && !generating && <Button type="button" size="sm" variant="ghost" onClick={() => setGenerationRevision(value => value + 1)}>생성 상태 확인</Button>}
          <a href={mapUrl} target="_blank" rel="noreferrer" className="factory-map-link">
            새 탭 <ExternalLink size={14} />
          </a>
          <Button type="button" size="sm" onClick={open} className="factory-map-full-button">
            <Maximize2 size={14} /> 전체 화면
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {message && <p className="factory-map-caption" role="status">{message}</p>}
        <Dialog open={dialog} onOpenChange={setDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>지금 지도 생성</DialogTitle>
              <DialogDescription>접속자가 없으면 현재 상태를 저장하고 복사본으로 지도를 생성합니다. 생성 중 접속하면 중단하며, 완료 전까지 기존 지도를 보여줍니다.</DialogDescription>
            </DialogHeader>
            <form onSubmit={generate} className="grid gap-4">
              <Label htmlFor="map-admin-password">관리자 설정 비밀번호</Label>
              <Input id="map-admin-password" type="password" autoComplete="current-password" required value={draft} onChange={event => setDraft(event.target.value)} />
              {message && <p role="status">{message}</p>}
              <Button type="submit" disabled={generating}>{generating ? "요청 중…" : "현재 저장본으로 생성"}</Button>
            </form>
          </DialogContent>
        </Dialog>
        <div ref={frameRef} className={full ? "factory-map-stage is-full" : "factory-map-stage"}>
          <iframe
            ref={iframeRef}
            src={mapSrc}
            title="나우비스 공장 지도 — 확대 및 이동"
            className="factory-map-frame"
            allowFullScreen
            referrerPolicy="no-referrer"
          />
          {full ? (
            <div className="factory-map-controls">
              <button type="button" className="factory-map-control factory-map-info" onClick={() => showInformation.current()} aria-label="지도 저장 정보 보기" title="지도 저장 정보 보기">
                <Info size={18} />
              </button>
              <button type="button" className="factory-map-control" onClick={close} aria-label="전체 화면 닫기">
                <X size={18} /> 닫기
              </button>
            </div>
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
