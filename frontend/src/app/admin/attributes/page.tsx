"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { AttributeType, AttributeValueConfig } from "@/lib/types";

export default function AttributesPage() {
  const [attributes, setAttributes] = useState<AttributeType[]>([]);
  const [valuesByAttr, setValuesByAttr] = useState<Record<number, AttributeValueConfig[]>>({});
  const [newAttrName, setNewAttrName] = useState("");
  const [newValue, setNewValue] = useState<Record<number, { name: string; value: string }>>({});

  async function load() {
    const attrs = await backendFetch<AttributeType[]>("/attributes");
    setAttributes(attrs);
    const entries = await Promise.all(
      attrs.map(async (a) => [a.id, await backendFetch<AttributeValueConfig[]>(`/attributes/${a.id}/values`)] as const)
    );
    setValuesByAttr(Object.fromEntries(entries));
  }

  useEffect(() => {
    load();
  }, []);

  async function createAttribute() {
    if (!newAttrName.trim()) return;
    await backendFetch("/attributes", { method: "POST", body: JSON.stringify({ name: newAttrName.trim(), is_primary: true }) });
    setNewAttrName("");
    await load();
  }

  async function createValue(attributeId: number) {
    const draft = newValue[attributeId] ?? { name: "", value: "" };
    if (!draft.name.trim() || !draft.value.trim()) return;
    await backendFetch(`/attributes/${attributeId}/values`, {
      method: "POST",
      body: JSON.stringify({ name: draft.name.trim(), value: draft.value.trim() }),
    });
    setNewValue({ ...newValue, [attributeId]: { name: "", value: "" } });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-lg flex flex-col gap-8">
      <h1 className="font-display text-lg font-semibold">Atributos (dimensões de agrupamento)</h1>

      {attributes.map((attr) => (
        <div key={attr.id} className="rounded-xl border border-mist p-4 flex flex-col gap-3">
          <h2 className="font-medium text-sm">{attr.name}</h2>
          <div className="flex flex-col gap-1">
            {(valuesByAttr[attr.id] ?? []).map((v) => (
              <div key={v.id} className="text-sm flex justify-between">
                <span>{v.name}</span>
                <span className="opacity-60">{v.value}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Rótulo"
              className={`${inputClass} flex-1`}
              value={newValue[attr.id]?.name ?? ""}
              onChange={(e) => setNewValue({ ...newValue, [attr.id]: { ...newValue[attr.id], name: e.target.value, value: newValue[attr.id]?.value ?? "" } })}
            />
            <input
              placeholder="Descrição"
              className={`${inputClass} flex-1`}
              value={newValue[attr.id]?.value ?? ""}
              onChange={(e) => setNewValue({ ...newValue, [attr.id]: { ...newValue[attr.id], value: e.target.value, name: newValue[attr.id]?.name ?? "" } })}
            />
            <button
              onClick={() => createValue(attr.id)}
              disabled={!newValue[attr.id]?.name?.trim() || !newValue[attr.id]?.value?.trim()}
              className="px-3 py-1.5 rounded-md bg-brand text-white text-xs disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>
      ))}

      <div className="flex gap-2 items-end">
        <label className="flex flex-col gap-1 text-xs flex-1">
          Novo atributo (ex: Time, Turno)
          <input className={inputClass} value={newAttrName} onChange={(e) => setNewAttrName(e.target.value)} />
        </label>
        <button
          onClick={createAttribute}
          disabled={!newAttrName.trim()}
          className="px-4 py-1.5 rounded-md bg-brand text-white text-sm disabled:opacity-40"
        >
          Criar
        </button>
      </div>
    </div>
  );
}
