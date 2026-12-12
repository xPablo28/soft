"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FACILITY_OPTIONS } from "@/lib/areas";
import { ui } from "@/lib/ui";

type Campus = { id: string; name: string; university_name: string };
type HostelValues = {
  id?: string;
  name: string;
  description: string;
  address: string;
  area: string;
  city: string;
  campus_id: string | null;
  latitude: string | null;
  longitude: string | null;
  distance_from_campus_km: string | null;
  security_information: string;
  facilities: string[];
  house_rules: string;
  check_in_information: string;
  status: string;
};

export function HostelForm({ campuses, values }: { campuses: Campus[]; values?: HostelValues }) {
  const router = useRouter();
  const [facilities, setFacilities] = useState<string[]>(values?.facilities ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const editing = Boolean(values?.id);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const payload = {
      name: data.get("name"),
      description: data.get("description"),
      address: data.get("address"),
      area: data.get("area"),
      city: data.get("city") || "Accra",
      campus_id: data.get("campus_id"),
      latitude: data.get("latitude") || null,
      longitude: data.get("longitude") || null,
      distance_from_campus_km: data.get("distance_from_campus_km") || null,
      security_information: data.get("security_information"),
      house_rules: data.get("house_rules"),
      check_in_information: data.get("check_in_information"),
      facilities,
    };
    try {
      const response = await fetch(editing ? `/api/hostels/${values?.id}` : "/api/hostels", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Could not save the listing.");
        setPending(false);
        return;
      }
      router.push(`/manager/hostels/${result.hostel_id}`);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={ui.card + " space-y-5"}>
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">Hostel name</label>
          <input id="name" name="name" className={ui.input} defaultValue={values?.name} required maxLength={120} />
        </div>
        <div>
          <label htmlFor="area" className="label">Area or neighbourhood</label>
          <input id="area" name="area" className={ui.input} defaultValue={values?.area} required maxLength={80} placeholder="e.g. Adabraka" />
        </div>
      </div>
      <div>
        <label htmlFor="description" className="label">Description</label>
        <textarea id="description" name="description" className={ui.textarea} defaultValue={values?.description} rows={5} required maxLength={3000} placeholder="Describe the rooms, the compound and what a student should expect. Be specific and accurate." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="address" className="label">Street address</label>
          <input id="address" name="address" className={ui.input} defaultValue={values?.address} maxLength={200} placeholder="Students see the area before booking" />
        </div>
        <div>
          <label htmlFor="city" className="label">City</label>
          <input id="city" name="city" className={ui.input} defaultValue={values?.city ?? "Accra"} required />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="campus_id" className="label">Nearest campus</label>
          <select id="campus_id" name="campus_id" className={ui.input} defaultValue={values?.campus_id ?? ""}>
            <option value="">Select a campus</option>
            {campuses.map((campus) => (
              <option key={campus.id} value={campus.id}>{campus.university_name} — {campus.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="distance_from_campus_km" className="label">Distance from campus (km)</label>
          <input id="distance_from_campus_km" name="distance_from_campus_km" inputMode="decimal" className={ui.input} defaultValue={values?.distance_from_campus_km ?? ""} placeholder="e.g. 1.2" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="latitude" className="label">Latitude</label>
          <input id="latitude" name="latitude" className={ui.input} defaultValue={values?.latitude ?? ""} placeholder="5.5566" />
        </div>
        <div>
          <label htmlFor="longitude" className="label">Longitude</label>
          <input id="longitude" name="longitude" className={ui.input} defaultValue={values?.longitude ?? ""} placeholder="-0.2074" />
          <p className="hint">Used for the approximate map pin. Find coordinates by right-clicking the location in OpenStreetMap or Google Maps.</p>
        </div>
      </div>
      <fieldset>
        <legend className="label">Facilities</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {FACILITY_OPTIONS.map((facility) => (
            <label key={facility} className="flex items-start gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={facilities.includes(facility)}
                onChange={(event) =>
                  setFacilities((current) =>
                    event.target.checked ? [...current, facility] : current.filter((item) => item !== facility),
                  )
                }
                className="mt-0.5 accent-flame-700"
              />
              {facility}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="security_information" className="label">Security information</label>
        <textarea id="security_information" name="security_information" className={ui.textarea} rows={3} defaultValue={values?.security_information} maxLength={1500} placeholder="Guard hours, gate access, CCTV, lighting." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="house_rules" className="label">House rules</label>
          <textarea id="house_rules" name="house_rules" className={ui.textarea} rows={3} defaultValue={values?.house_rules} maxLength={1500} />
        </div>
        <div>
          <label htmlFor="check_in_information" className="label">Check-in information</label>
          <textarea id="check_in_information" name="check_in_information" className={ui.textarea} rows={3} defaultValue={values?.check_in_information} maxLength={1500} />
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-line pt-4">
        <button type="submit" className={ui.btn} disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Create listing"}</button>
        <p className="text-xs text-ink-500">New listings start as a draft. Submit when the details and photographs are complete.</p>
      </div>
    </form>
  );
}
