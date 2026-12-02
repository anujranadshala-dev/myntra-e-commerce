import { Schema, model } from 'mongoose';

/**
 * Conversation memory. `_id` is a random UUID handed to the client. For guest sessions it acts as a bearer
 * secret (unguessable). Sessions owned by a user can only be read by that user.
 * A TTL index deletes conversations 7 days after the last message.
 */
const chatSessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // Stored in the provider-agnostic ChatMessage format (see llm.ts). Mixed: tool results are free-form JSON.
    messages: { type: [Schema.Types.Mixed], default: [] },
    usage: {
      inputTokens: { type: Number, default: 0 },
      outputTokens: { type: Number, default: 0 },
    },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, minimize: false },
);

chatSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ChatSession = model('ChatSession', chatSessionSchema);
