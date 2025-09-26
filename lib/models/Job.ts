import mongoose, { Schema, Document } from 'mongoose'

export interface IJob extends Document {
  jobId: string
  status: 'queued' | 'running' | 'done' | 'error'
  percent?: number
  logTail?: string
  filePath: string
  action: 'subtitles' | 'smart_cuts' | 'voiceover'
  template: 'neon' | 'clean' | 'boxed' | 'minimal'
  voiceoverMode?: 'mix' | 'replace'
  brandPreset?: string
  bgm?: boolean
  selectedLangs?: string[]
  createdAt: Date
  updatedAt: Date
}

const JobSchema: Schema = new Schema({
  jobId: { type: String, required: true, unique: true },
  status: { type: String, enum: ['queued', 'running', 'done', 'error'], required: true },
  percent: { type: Number },
  logTail: { type: String },
  filePath: { type: String, required: true },
  action: { type: String, enum: ['subtitles', 'smart_cuts', 'voiceover'], required: true },
  template: { type: String, enum: ['neon', 'clean', 'boxed', 'minimal'], required: true },
  voiceoverMode: { type: String, enum: ['mix', 'replace'] },
  brandPreset: { type: String },
  bgm: { type: Boolean },
  selectedLangs: [{ type: String }],
}, {
  timestamps: true,
})

export default mongoose.models.Job || mongoose.model<IJob>('Job', JobSchema)
