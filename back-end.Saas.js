require("dotenv").config();

const express = require("express");
const cors = require("cors");

const app = express();

const PORT = process.env.PORT || 3000;


// ======================================================
// MIDDLEWARE
// ======================================================

app.use(cors());

app.use(express.json({
    limit: "2mb"
}));


// ======================================================
// FRONTEND
// ======================================================

app.get("/", (req, res) => {

    res.sendFile(
        require("path").join(
            __dirname,
            "index.html"
        )
    );

});


// ======================================================
// HEALTH
// ======================================================

app.get("/health", (req, res) => {

    res.json({
        success: true,
        service: "AI SaaS",
        status: "online"
    });

});


// ======================================================
// CONFIGURAÇÃO DOS PLANOS
// ======================================================

const PLANS = {

    open_source: {

        name: "Open Source",

        provider: "mistral",

        model:
            process.env.MISTRAL_MODEL,

        apiKey:
            process.env.MISTRAL_API_KEY

    },


    intermediate: {

        name: "Gemini Intermediário",

        provider: "gemini",

        model:
            process.env.GEMINI_MODEL,

        apiKey:
            process.env.GEMINI_API_KEY

    },


    frontier: {

        name: "Frontier Premium",

        provider: "openai",

        model:
            process.env.OPENAI_MODEL,

        apiKey:
            process.env.OPENAI_API_KEY

    }

};


// ======================================================
// PROMPT
// ======================================================

function createPrompt(text) {

    return `
Você é um sistema profissional de análise textual para uma aplicação B2B SaaS.

Analise o texto fornecido pelo usuário.

Responda SOMENTE em JSON válido.

Formato obrigatório:

{
  "summary": "resumo executivo do texto",
  "sentiment": "positivo|neutro|negativo",
  "urgency": "baixa|media|alta",
  "confidence": 0.0,
  "topics": ["tópico 1", "tópico 2"],
  "intent": ["intenção 1", "intenção 2"]
}

Regras:

- confidence deve ser um número entre 0 e 1.
- Não escreva markdown.
- Não coloque o JSON dentro de \`\`\`.
- Seja objetivo.
- Analise somente o texto recebido.

Texto:

${text}
`;

}


// ======================================================
// JSON SEGURO
// ======================================================

function parseModelJSON(content) {

    if (!content) {

        throw new Error(
            "O modelo não retornou conteúdo."
        );

    }


    let clean =
        String(content)
            .trim();


    clean =
        clean
            .replace(/^```json/i, "")
            .replace(/^```/i, "")
            .replace(/```$/i, "")
            .trim();


    try {

        return JSON.parse(clean);

    } catch (error) {

        /*
         * Caso o modelo tenha colocado texto
         * antes/depois do JSON.
         */

        const start =
            clean.indexOf("{");

        const end =
            clean.lastIndexOf("}");


        if (
            start !== -1 &&
            end !== -1 &&
            end > start
        ) {

            const jsonText =
                clean.substring(
                    start,
                    end + 1
                );


            try {

                return JSON.parse(
                    jsonText
                );

            } catch {}

        }


        /*
         * Fallback.
         */

        return {

            summary:
                clean,

            sentiment:
                "neutro",

            urgency:
                "media",

            confidence:
                0.5,

            topics: [],

            intent: []

        };

    }

}


// ======================================================
// MISTRAL
// ======================================================

async function callMistral(
    text,
    plan
) {

    if (
        !plan.apiKey ||
        plan.apiKey === "SUA_CHAVE"
    ) {

        throw new Error(
            "MISTRAL_API_KEY não configurada."
        );

    }


    const response =
        await fetch(
            "https://api.mistral.ai/v1/chat/completions",
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json",

                    "Authorization":
                        `Bearer ${plan.apiKey}`

                },

                body:
                    JSON.stringify({

                        model:
                            plan.model,

                        messages: [

                            {

                                role:
                                    "system",

                                content:
                                    "Você é um analista empresarial. Responda exclusivamente com JSON válido."

                            },

                            {

                                role:
                                    "user",

                                content:
                                    createPrompt(
                                        text
                                    )

                            }

                        ],

                        temperature:
                            0.1

                    })

            }
        );


    if (!response.ok) {

        const errorText =
            await response.text();


        throw new Error(
            `Mistral ${response.status}: ${errorText}`
        );

    }


    const data =
        await response.json();


    const content =
        data
            ?.choices?.[0]
            ?.message?.content;


    return parseModelJSON(
        content
    );

}


// ======================================================
// GEMINI
// ======================================================

async function callGemini(
    text,
    plan
) {

    if (
        !plan.apiKey ||
        plan.apiKey === "SUA_CHAVE"
    ) {

        throw new Error(
            "GEMINI_API_KEY não configurada."
        );

    }


    const url =
        `https://generativelanguage.googleapis.com/v1beta/models/${plan.model}:generateContent?key=${plan.apiKey}`;


    const response =
        await fetch(
            url,
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body:
                    JSON.stringify({

                        contents: [

                            {

                                role:
                                    "user",

                                parts: [

                                    {

                                        text:
                                            createPrompt(
                                                text
                                            )

                                    }

                                ]

                            }

                        ],

                        generationConfig: {

                            temperature:
                                0.1,

                            responseMimeType:
                                "application/json"

                        }

                    })

            }
        );


    if (!response.ok) {

        const errorText =
            await response.text();


        throw new Error(
            `Gemini ${response.status}: ${errorText}`
        );

    }


    const data =
        await response.json();


    const content =
        data
            ?.candidates?.[0]
            ?.content?.parts?.[0]
            ?.text;


    return parseModelJSON(
        content
    );

}


// ======================================================
// OPENAI
// ======================================================

async function callOpenAI(
    text,
    plan
) {

    if (
        !plan.apiKey ||
        plan.apiKey === "SUA_CHAVE"
    ) {

        throw new Error(
            "OPENAI_API_KEY não configurada."
        );

    }


    const response =
        await fetch(
            "https://api.openai.com/v1/chat/completions",
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json",

                    "Authorization":
                        `Bearer ${plan.apiKey}`

                },

                body:
                    JSON.stringify({

                        model:
                            plan.model,

                        messages: [

                            {

                                role:
                                    "system",

                                content:
                                    "Você é um analista empresarial. Responda exclusivamente com JSON válido."

                            },

                            {

                                role:
                                    "user",

                                content:
                                    createPrompt(
                                        text
                                    )

                            }

                        ]

                    })

            }
        );


    if (!response.ok) {

        const errorText =
            await response.text();


        throw new Error(
            `OpenAI ${response.status}: ${errorText}`
        );

    }


    const data =
        await response.json();


    const content =
        data
            ?.choices?.[0]
            ?.message?.content;


    return parseModelJSON(
        content
    );

}


// ======================================================
// CHAMAR MODELO
// ======================================================

async function executeAI(
    planId,
    text
) {

    const plan =
        PLANS[planId];


    if (!plan) {

        throw new Error(
            "Plano inválido."
        );

    }


    const start =
        Date.now();


    let result;


    if (
        plan.provider ===
        "mistral"
    ) {

        result =
            await callMistral(
                text,
                plan
            );

    }


    else if (
        plan.provider ===
        "gemini"
    ) {

        result =
            await callGemini(
                text,
                plan
            );

    }


    else if (
        plan.provider ===
        "openai"
    ) {

        result =
            await callOpenAI(
                text,
                plan
            );

    }


    else {

        throw new Error(
            "Provider não suportado."
        );

    }


    const latency =
        Date.now() -
        start;


    return {

        result,

        model:
            plan.model,

        provider:
            plan.provider,

        plan:
            plan.name,

        latency

    };

}


// ======================================================
// API PRINCIPAL
// ======================================================

app.post(
    "/api/analyze",
    async (req, res) => {

        try {

            const {
                text,
                plan
            } =
                req.body;


            // ------------------------------------------
            // VALIDAR TEXTO
            // ------------------------------------------

            if (
                typeof text !==
                "string"
            ) {

                return res
                    .status(400)
                    .json({

                        success:
                            false,

                        error:
                            "O campo 'text' é obrigatório."

                    });

            }


            const cleanText =
                text.trim();


            if (!cleanText) {

                return res
                    .status(400)
                    .json({

                        success:
                            false,

                        error:
                            "Digite um texto."

                    });

            }


            if (
                cleanText.length >
                30000
            ) {

                return res
                    .status(400)
                    .json({

                        success:
                            false,

                        error:
                            "O texto excede 30.000 caracteres."

                    });

            }


            // ------------------------------------------
            // VALIDAR PLANO
            // ------------------------------------------

            if (
                !PLANS[plan]
            ) {

                return res
                    .status(400)
                    .json({

                        success:
                            false,

                        error:
                            "Plano inválido."

                    });

            }


            console.log(
                `\n[AI] Plano: ${plan}`
            );

            console.log(
                `[AI] Provider: ${PLANS[plan].provider}`
            );

            console.log(
                `[AI] Modelo: ${PLANS[plan].model}`
            );


            // ------------------------------------------
            // EXECUTAR
            // ------------------------------------------

            const result =
                await executeAI(
                    plan,
                    cleanText
                );


            // ------------------------------------------
            // RESPONSE
            // ------------------------------------------

            return res.json({

                success:
                    true,

                plan: {

                    id:
                        plan,

                    name:
                        result.plan

                },

                model: {

                    provider:
                        result.provider,

                    name:
                        result.model

                },

                performance: {

                    latency:
                        result.latency

                },

                analysis:
                    result.result

            });


        } catch (error) {

            console.error(
                "\n[ERROR]",
                error.message
            );


            return res
                .status(500)
                .json({

                    success:
                        false,

                    error:
                        "Não foi possível processar a análise.",

                    details:
                        error.message

                });

        }

    }
);


// ======================================================
// START
// ======================================================

app.listen(
    PORT,
    () => {

        console.log("");
        console.log(
            "========================================"
        );

        console.log(
            "       AI SaaS - BACKEND"
        );

        console.log(
            "========================================"
        );

        console.log(
            `Servidor: http://localhost:${PORT}`
        );

        console.log(
            `Frontend: http://localhost:${PORT}`
        );

        console.log(
            "========================================"
        );

    }
);