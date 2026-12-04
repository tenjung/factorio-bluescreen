import { ExternalLink, Map } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const mapUrl = "/factory-map/index.html";

export function ServerMap() {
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
            크게 보기 <ExternalLink size={14} />
          </a>
        </div>
      </CardHeader>
      <CardContent>
        <iframe
          src={mapUrl}
          title="나우비스 공장 지도 — 확대 및 이동"
          className="factory-map-frame"
          allowFullScreen
          referrerPolicy="no-referrer"
        />
        <p className="factory-map-caption">
          매일 새벽 3시, 접속자가 없을 때 지도를 갱신합니다. 새 지도 생성 중에도 이전 지도를 볼 수 있습니다.
        </p>
      </CardContent>
    </Card>
  );
}
