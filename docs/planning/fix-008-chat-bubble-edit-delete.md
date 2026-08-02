# Implementation Summary: Chat Bubble Edit/Delete Actions

**Date:** 2026-08-02  
**Scope:** Minor feature addition — no PRD created  
**Type:** UI enhancement + API extension

---

## Overview

Add edit and delete actions to chat message bubbles. Users hover over a message → three-dot menu appears → click Edit to modify content in a dialog, or Delete to remove after confirmation.

---

## Files to Modify/Create

### 1. Backend API (NEW FILE)
**`src/routes/api/notes/[noteId]/items/[itemId]/+server.ts`**

Add two handlers:

- **PATCH**: Update `note_items.content` for the given item
  - Authorization: same as GET items — user owns note OR is admin
  - Request body: `{ content: string }`
  - Validation: content.trim() required
  - Returns: `{ item: NoteItem }`

- **DELETE**: Remove the item from `note_items`
  - Authorization: same as PATCH
  - Also delete attachment file from filesystem if `attachmentPath` exists
  - Returns: `{ success: true }`

**Pattern:** Reuse `getOwnedNote()` helper from `items/+server.ts` for authorization.

---

### 2. Store Methods
**`src/lib/notes.svelte.ts`**

Add two methods to `NotesStore` class:

```typescript
async updateItem(noteId: number, itemId: number, content: string) {
  this.error = "";
  try {
    const res = await fetch(`/api/notes/${noteId}/items/${itemId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) throw new Error("Failed to update item");
    const body = (await res.json()) as { item: NoteItem };
    // Update the item in this.items array
    const idx = this.items.findIndex((i) => i.id === itemId);
    if (idx !== -1) this.items[idx] = body.item;
  } catch (e) {
    this.error = e instanceof Error ? e.message : "Something went wrong";
    throw e;
  }
}

async deleteItem(noteId: number, itemId: number) {
  this.error = "";
  try {
    const res = await fetch(`/api/notes/${noteId}/items/${itemId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete item");
    // Remove from this.items array
    this.items = this.items.filter((i) => i.id !== itemId);
  } catch (e) {
    this.error = e instanceof Error ? e.message : "Something went wrong";
    throw e;
  }
}
```

---

### 3. Frontend UI
**`src/routes/dashboard/[idUser]/[idNote]/+page.svelte`**

**Imports to add:**
```svelte
import { MoreVertical } from "@lucide/svelte";
import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
import * as Dialog from "$lib/components/ui/dialog/index.js";
```

**State to add:**
```typescript
let editDialogOpen = $state(false);
let editingItem = $state<NoteItem | null>(null);
let editContent = $state("");

let deleteDialogOpen = $state(false);
let deletingItem = $state<NoteItem | null>(null);
```

**UI changes:**

1. **Chat bubble wrapper**: Add hover state and three-dot button
   - Wrap each bubble in a `<div class="group relative">` container
   - Add `MoreVertical` button (absolute positioned top-right, hidden by default, `group-hover:opacity-100`)
   - Button triggers dropdown menu

2. **Dropdown menu** (appears on three-dot click):
   ```svelte
   <DropdownMenu.Root>
     <DropdownMenu.Trigger asChild let:builder>
       <Button builders={[builder]} variant="ghost" size="icon-sm">
         <MoreVertical class="h-4 w-4" />
       </Button>
     </DropdownMenu.Trigger>
     <DropdownMenu.Content>
       <DropdownMenu.Item on:click={() => openEditDialog(item)}>
         Edit
       </DropdownMenu.Item>
       <DropdownMenu.Item on:click={() => openDeleteDialog(item)}>
         Delete
       </DropdownMenu.Item>
     </DropdownMenu.Content>
   </DropdownMenu.Root>
   ```

3. **Edit dialog**:
   ```svelte
   <Dialog.Root bind:open={editDialogOpen}>
     <Dialog.Content>
       <Dialog.Header>
         <Dialog.Title>Edit Message</Dialog.Title>
       </Dialog.Header>
       <textarea bind:value={editContent} class="..." rows="4" />
       <Dialog.Footer>
         <Button variant="outline" on:click={() => editDialogOpen = false}>
           Cancel
         </Button>
         <Button on:click={handleSaveEdit}>Save</Button>
       </Dialog.Footer>
     </Dialog.Content>
   </Dialog.Root>
   ```

4. **Delete confirmation dialog**:
   ```svelte
   <Dialog.Root bind:open={deleteDialogOpen}>
     <Dialog.Content>
       <Dialog.Header>
         <Dialog.Title>Delete Message</Dialog.Title>
         <Dialog.Description>
           This action cannot be undone.
         </Dialog.Description>
       </Dialog.Header>
       <Dialog.Footer>
         <Button variant="outline" on:click={() => deleteDialogOpen = false}>
           Cancel
         </Button>
         <Button variant="destructive" on:click={handleConfirmDelete}>
           Delete
         </Button>
       </Dialog.Footer>
     </Dialog.Content>
   </Dialog.Root>
   ```

**Handler functions:**

```typescript
function openEditDialog(item: NoteItem) {
  editingItem = item;
  editContent = item.content;
  editDialogOpen = true;
}

async function handleSaveEdit() {
  if (!editingItem || !notesStore.selected) return;
  try {
    await notesStore.updateItem(
      notesStore.selected.id,
      editingItem.id,
      editContent.trim()
    );
    editDialogOpen = false;
  } catch (e) {
    // Error already set in store
  }
}

function openDeleteDialog(item: NoteItem) {
  deletingItem = item;
  deleteDialogOpen = true;
}

async function handleConfirmDelete() {
  if (!deletingItem || !notesStore.selected) return;
  try {
    await notesStore.deleteItem(notesStore.selected.id, deletingItem.id);
    deleteDialogOpen = false;
  } catch (e) {
    // Error already set in store
  }
}
```

---

## Acceptance Criteria

- [ ] Hovering over a chat bubble shows the three-dot menu button
- [ ] Clicking three-dot menu shows Edit and Delete options
- [ ] Clicking Edit opens dialog with textarea pre-filled with current content
- [ ] Saving edit updates the message in the bubble (UI reflects change immediately)
- [ ] Clicking Delete opens confirmation dialog
- [ ] Confirming delete removes the message from the chat (UI reflects removal immediately)
- [ ] Edit/delete actions only affect the user's own messages (authorization enforced on backend)
- [ ] If message has an attachment and is deleted, the attachment file is also removed from filesystem

---

## Agent Assignment

**Phase 1: Backend API**
- **Agent:** Backend Developer
- **Files:** `src/routes/api/notes/[noteId]/items/[itemId]/+server.ts` (new)
- **Task:** Create PATCH and DELETE handlers with authorization + attachment cleanup

**Phase 2: Store Methods**
- **Agent:** Backend Developer
- **Files:** `src/lib/notes.svelte.ts`
- **Task:** Add `updateItem()` and `deleteItem()` methods to `NotesStore`

**Phase 3: Frontend UI**
- **Agent:** Frontend Developer
- **Files:** `src/routes/dashboard/[idUser]/[idNote]/+page.svelte`
- **Task:** Add hover menu button, dropdown, edit dialog, delete dialog, and handlers

**Phase 4: Review**
- **Agent:** Reviewer
- **Task:** Verify all acceptance criteria, test authorization, check attachment cleanup

---

## Technical Notes

- **No schema changes** — existing `note_items` table has all required fields
- **No new dependencies** — `@lucide/svelte`, `dropdown-menu`, and `dialog` components already installed
- **Authorization pattern** — reuse `getOwnedNote()` helper from existing items endpoint
- **File cleanup** — DELETE handler must use `unlink()` to remove attachment file if `attachmentPath` exists
- **Optimistic UI** — store methods update `this.items` array immediately after successful API response

---

## Estimated Complexity

**Small (S)** — straightforward CRUD + UI interactions, ~2-3 hours implementation + review
