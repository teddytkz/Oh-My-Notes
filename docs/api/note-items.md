# Note Items API

*Last updated: 2026-08-02*

Endpoints for creating, updating, and deleting individual items (messages) within a note.

## Table of Contents

- [Authentication](#authentication)
- [PATCH /api/notes/[noteId]/items/[itemId]](#patch-apinotesnoteiditemsitemid)
- [DELETE /api/notes/[noteId]/items/[itemId]](#delete-apinotesnoteiditemsitemid)

---

## Authentication

All endpoints require session-based authentication. The authenticated user must be either:

- The **owner** of the parent note (`note.user_id` matches session user), or
- An **administrator** (`role = 'administrator'`)

Unauthenticated requests receive `401 Unauthorized`.

---

## PATCH `/api/notes/[noteId]/items/[itemId]`

Update the text content of an existing note item.

**Description:** Replaces the `content` field of a note item. Attachment metadata is immutable — this endpoint only modifies text content.

### Request

**Headers:**

```http
Content-Type: application/json
```

**Body:**

```json
{
  "content": "Updated message text"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `content` | string | Yes | New content. Must be non-empty after trimming. Max 65,535 bytes (MySQL TEXT limit). |

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `noteId` | number | ID of the parent note |
| `itemId` | number | ID of the item to update |

### Response

**Success — 200 OK**

```json
{
  "item": {
    "id": 42,
    "noteId": 7,
    "content": "Updated message text",
    "createdAt": "2026-08-02T10:30:00.000Z",
    "attachmentFilename": null,
    "attachmentMimeType": null,
    "attachmentSize": null,
    "attachmentPath": null
  }
}
```

**Error Responses:**

| Status | Code | Condition |
|--------|------|-----------|
| 400 | `Invalid note or item id` | `noteId` or `itemId` is not a valid number |
| 400 | `Content is required` | `content` is missing, not a string, or empty after trimming |
| 401 | `Unauthorized` | No valid session |
| 404 | `Not found` | Item doesn't exist, doesn't belong to the note, or user lacks access |
| 413 | `Content exceeds maximum length (64KB)` | Content exceeds 65,535 bytes |

### Example

```bash
curl -X PATCH /api/notes/7/items/42 \
  -H "Content-Type: application/json" \
  -d '{"content": "Corrected typo"}'
```

---

## DELETE `/api/notes/[noteId]/items/[itemId]`

Delete a note item and its attachment (if any).

**Description:** Permanently removes the item from the database. If the item has an associated file attachment, the file is also deleted from disk.

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `noteId` | number | ID of the parent note |
| `itemId` | number | ID of the item to delete |

### Response

**Success — 204 No Content**

Empty body.

**Error Responses:**

| Status | Code | Condition |
|--------|------|-----------|
| 400 | `Invalid note or item id` | `noteId` or `itemId` is not a valid number |
| 401 | `Unauthorized` | No valid session |
| 404 | `Not found` | Item doesn't exist, doesn't belong to the note, or user lacks access |
| 500 | `Invalid file path` | Attachment path failed security validation (path traversal blocked) |

### Side Effects

- Deletes the attachment file from the `uploads/` directory if `attachmentPath` is set
- Path traversal is blocked: only files within the `uploads/` directory are deleted; attempts are logged

### Example

```bash
curl -X DELETE /api/notes/7/items/42
```
