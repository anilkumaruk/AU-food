"use client";

import { useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, ErrorNote, Field, Modal, Spinner, Toggle, VegMark, inputClass } from "@/components/ui";
import { api, inr, useData } from "@/lib/client";

export default function AdminMenu() {
  const { data, error, reload } = useData("/api/admin/menu", "admin");
  const [editing, setEditing] = useState<any>(null);
  const [newCategory, setNewCategory] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner label="Loading your menu" />;

  const patch = async (id: string, body: object) => {
    setActionError(null);
    try {
      await api(`/api/admin/menu/${id}`, { method: "PATCH", body });
    } catch (e) {
      setActionError((e as Error).message);
    }
    reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-extrabold text-navy-900">Menu and prices</h1><p className="text-sm text-slate-600">You set your own prices. Changes reach students instantly and never affect past orders.</p></div>
        <Button variant="accent" onClick={() => setEditing({ isNew: true, name: "", description: "", price: "", categoryId: data.categories[0]?.id, image: "", isVeg: true, enabled: true, soldOut: false, allowInstructions: true })}><Plus className="h-4 w-4" aria-hidden />Add item</Button>
      </div>

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      {data.categories.map((c: any) => {
        const items = data.items.filter((i: any) => i.categoryId === c.id);
        return (
          <section key={c.id}>
            <h2 className="mb-2 font-bold text-navy-900">{c.name} <span className="font-normal text-slate-500">({items.length})</span></h2>
            <Card className="divide-y divide-slate-100">
              {items.map((i: any) => (
                <div key={i.id} className={`flex flex-wrap items-center gap-3 p-3 ${!i.enabled ? "opacity-60" : ""}`}>
                  <img src={i.image} alt="" className="h-14 w-14 rounded-xl object-cover" />
                  <div className="min-w-44 flex-1">
                    <p className="flex items-center gap-1.5 font-semibold text-navy-900"><VegMark veg={i.isVeg} />{i.name}</p>
                    <p className="font-bold tabular-nums text-slate-700">{inr(i.price)}</p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                    <span className="flex items-center gap-2">In stock<Toggle label={`${i.name} in stock`} checked={!i.soldOut} onChange={(v) => patch(i.id, { soldOut: !v })} /></span>
                    <span className="flex items-center gap-2">On menu<Toggle label={`${i.name} on menu`} checked={i.enabled} onChange={(v) => patch(i.id, { enabled: v })} /></span>
                    <Button size="sm" variant="outline" aria-label={`Edit ${i.name}`} onClick={() => setEditing({ ...i })}><Pencil className="h-4 w-4" aria-hidden />Edit</Button>
                  </div>
                </div>
              ))}
              {!items.length && <p className="p-4 text-sm text-slate-500">No items in this category yet.</p>}
            </Card>
          </section>
        );
      })}

      <form
        className="flex max-w-md gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setActionError(null);
          try {
            await api("/api/admin/menu", { body: { op: "category", name: newCategory } });
            setNewCategory("");
            reload();
          } catch (err) {
            setActionError((err as Error).message);
          }
        }}
      >
        <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="New category name" aria-label="New category name" className={inputClass} />
        <Button type="submit" variant="outline" disabled={!newCategory.trim()} className="shrink-0">Add category</Button>
      </form>

      {editing && <ItemEditor item={editing} categories={data.categories} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ItemEditor({ item, categories, onClose, onSaved }: { item: any; categories: any[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(item);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: string, v: unknown) => setForm((f: any) => ({ ...f, [k]: v }));

  // Shrink on the device before upload, so canteen staff can use phone photos directly.
  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      set("image", canvas.toDataURL("image/jpeg", 0.82));
    } catch {
      setError("Couldn't read that image. Try a JPG or PNG.");
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const body = { name: form.name, description: form.description, price: Number(form.price), categoryId: form.categoryId, image: form.image, isVeg: form.isVeg, enabled: form.enabled, soldOut: form.soldOut, allowInstructions: form.allowInstructions };
    try {
      if (form.isNew) await api("/api/admin/menu", { body });
      else await api(`/api/admin/menu/${form.id}`, { method: "PATCH", body });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={form.isNew ? "Add a menu item" : `Edit ${item.name}`}>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {form.image ? <img src={form.image} alt="" className="h-20 w-20 rounded-xl object-cover" /> : <div className="grid h-20 w-20 place-items-center rounded-xl bg-slate-100 text-slate-400"><ImagePlus className="h-6 w-6" aria-hidden /></div>}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Upload food photo" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button variant="outline" onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" aria-hidden />{form.image ? "Change photo" : "Upload photo"}</Button>
        </div>
        <Field label="Item name"><input value={form.name} maxLength={80} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Description"><textarea value={form.description} maxLength={300} rows={2} onChange={(e) => set("description", e.target.value)} className={`${inputClass} h-auto py-2`} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (₹)"><input type="number" min={1} max={5000} inputMode="numeric" value={form.price} onChange={(e) => set("price", e.target.value)} className={inputClass} /></Field>
          <Field label="Category">
            <select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)} className={inputClass}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
        </div>
        <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">
          <div className="flex items-center justify-between">Vegetarian<Toggle label="Vegetarian" checked={form.isVeg} onChange={(v) => set("isVeg", v)} /></div>
          <div className="flex items-center justify-between">Allow special instructions<Toggle label="Allow special instructions" checked={form.allowInstructions} onChange={(v) => set("allowInstructions", v)} /></div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button size="lg" className="w-full" loading={busy} onClick={save}>{form.isNew ? "Add to menu" : "Save changes"}</Button>
        {!form.isNew && (confirmDelete ? (
          <div className="rounded-xl bg-red-50 p-3">
            <p className="text-sm font-medium text-red-900">Delete {item.name}? Past orders keep their records.</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={() => setConfirmDelete(false)}>Keep it</Button>
              <Button size="sm" variant="danger" onClick={async () => { await api(`/api/admin/menu/${item.id}`, { method: "DELETE" }); onSaved(); }}>Delete item</Button>
            </div>
          </div>
        ) : <Button variant="ghost" className="w-full !text-red-800" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" aria-hidden />Delete item</Button>)}
      </div>
    </Modal>
  );
}
