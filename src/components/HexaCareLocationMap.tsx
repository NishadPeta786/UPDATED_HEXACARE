import { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';

// Hexaware Technologies, Siruseri, Gate 1 — SIPCOT IT Park, Chennai
const HEXAWARE_SIRUSERI_GATE_1 = {
  lat: 12.8231,
  lng: 80.2215,
};

function SiruseriGateMarker() {
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={HEXAWARE_SIRUSERI_GATE_1}
        title="HexaCare Hospital — Hexaware, Siruseri, Gate 1"
        onClick={() => setInfoOpen((prev) => !prev)}
      >
        <Pin
          background="#0F766E"
          borderColor="#115E59"
          glyphColor="#FFFFFF"
          scale={1.15}
        />
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-0.5 text-slate-900">
            <div className="text-xs font-bold text-teal-800">
              HexaCare Multi-Specialty Hospital
            </div>
            <div className="mt-0.5 text-[11px] text-slate-700 leading-snug">
              Hexaware, Siruseri, Gate 1 · SIPCOT IT Park, OMR, Chennai 603103
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">
              24/7 Emergency, Pharmacy &amp; Diagnostics
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export default function HexaCareLocationMap() {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();

  if (!apiKey) {
    return (
      <div className="h-[340px] w-full rounded-lg border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center gap-2">
        <MapPin className="w-6 h-6 text-teal-700" />
        <div className="text-sm font-semibold text-slate-900">
          Hexaware, Siruseri, Gate 1 — SIPCOT IT Park, Chennai
        </div>
        <p className="text-xs text-slate-600 max-w-sm">
          Old Mahabalipuram Road (OMR), Siruseri, Tamil Nadu 603103 · 12.8231° N, 80.2215° E
        </p>
        <a
          href="https://www.google.com/maps/search/?api=1&query=Hexaware+Siruseri+Gate+1+SIPCOT+IT+Park+Chennai"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900"
        >
          <span>Open Directions in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  return (
    <div className="h-[340px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
      <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="IN">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={HEXAWARE_SIRUSERI_GATE_1}
          defaultZoom={16}
          gestureHandling="cooperative"
          mapTypeControl={false}
          streetViewControl={false}
          style={{ width: '100%', height: '100%' }}
        >
          <SiruseriGateMarker />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
