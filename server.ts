import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/decode-term', async (req, res) => {
    const rawTerm = typeof req.body?.term === 'string' ? req.body.term.trim() : '';
    const existingConcepts: Array<{ id: string; title: string; discipline: string }> =
      Array.isArray(req.body?.existingConcepts)
        ? req.body.existingConcepts.slice(0, 24).map((c: unknown) => {
            const item = c as { id?: unknown; title?: unknown; discipline?: unknown };
            return {
              id: typeof item?.id === 'string' ? item.id.slice(0, 80) : '',
              title: typeof item?.title === 'string' ? item.title.slice(0, 80) : '',
              discipline: typeof item?.discipline === 'string' ? item.discipline.slice(0, 30) : '',
            };
          })
        : [];

    if (!rawTerm) {
      res.status(400).json({ error: '请输入需要解码的术语或概念名称。' });
      return;
    }

    if (rawTerm.length > 80) {
      res.status(400).json({ error: '术语长度请控制在 80 个字符以内。' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini 服务尚未配置 API 密钥，请在 Settings > Secrets 中检查 GEMINI_API_KEY。',
      });
      return;
    }

    const existingListText = existingConcepts
      .filter((c) => c.id && c.title)
      .map((c) => `- ${c.id}: ${c.title} (${c.discipline})`)
      .join('\n');

    const prompt = [
      `请为跨学科学习工作台“万象图谱”深度解码术语：「${rawTerm}」。`,
      '要求：',
      '1. 用清晰直白、去晦涩化的中文提炼其核心直觉（coreIntuition，100-220字）。',
      '2. 提炼一个可以画成视觉结构图的简短空间/过程意象（visualSummary，40-120字），以及 4 到 5 个按演化/因果递进的视觉图示节点（diagramSteps，每步 6-24 字）。',
      '3. 找出 3 个跨学科同构类比（bridges），必须跨越至少 2 个与本术语不同的学科（可选学科：biology、chemistry、sociology、history、systems），说清楚“底层结构为什么是同一个模式”。',
      '4. 给出 3 个关键历史脉络节点（historyMilestones），展示这个概念或现象在人类历史与思想史上的演变。',
      existingListText
        ? `5. 从以下已有图谱节点中选出 1 到 3 个最相关的节点 ID（relatedIds）：\n${existingListText}`
        : '5. relatedIds 返回空数组。',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          '你是一位精通生物学、化学、社会学、历史学与系统科学的跨学科通识学者。你擅长用直观图像和结构同构帮学习者秒懂陌生术语，绝不说空话套话，输出严格遵循 JSON Schema。',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: '规范中文术语名称（最多30字）' },
              englishName: { type: 'string', description: '英文专业对应词' },
              discipline: {
                type: 'string',
                enum: ['biology', 'chemistry', 'sociology', 'history', 'systems'],
              },
              motif: {
                type: 'string',
                enum: ['aggregation', 'evolution', 'equilibrium', 'diffusion'],
              },
              coreIntuition: { type: 'string', description: '一句话本质与直觉解释' },
              visualSummary: { type: 'string', description: '如何用脑海中的动态画面理解它' },
              diagramSteps: {
                type: 'array',
                items: { type: 'string' },
                description: '4到5个过程/结构图节点步骤',
              },
              bridges: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    discipline: {
                      type: 'string',
                      enum: ['biology', 'chemistry', 'sociology', 'history', 'systems'],
                    },
                    targetConcept: { type: 'string' },
                    mechanism: { type: 'string' },
                  },
                  required: ['discipline', 'targetConcept', 'mechanism'],
                },
              },
              historyMilestones: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    era: { type: 'string' },
                    event: { type: 'string' },
                  },
                  required: ['era', 'event'],
                },
              },
              relatedIds: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'title',
              'englishName',
              'discipline',
              'motif',
              'coreIntuition',
              'visualSummary',
              'diagramSteps',
              'bridges',
              'historyMilestones',
              'relatedIds',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: '模型返回为空，请稍后重试。' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ concept: parsed });
    } catch (error: unknown) {
      const errMessage = error instanceof Error ? error.message : String(error);
      console.error('Gemini decode-term error:', errMessage);
      if (errMessage.includes('PERMISSION_DENIED') || errMessage.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'API 密钥权限不足或无效，请在 Settings > Secrets 面板检查配置。',
        });
        return;
      }
      if (errMessage.includes('RESOURCE_EXHAUSTED') || errMessage.includes('429')) {
        res.status(429).json({
          error: '当前请求配额已耗尽，请稍后再试或在 Settings > Secrets 中检查账单配额。',
        });
        return;
      }
      res.status(502).json({
        error: `术语解码失败：${errMessage.slice(0, 180)}`,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Polymath Atlas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
