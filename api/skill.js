const { SkillBuilders } = require('ask-sdk-core');
const { ExpressAdapter } = require('ask-sdk-express-adapter');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const express = require('express');

// Configuração do Gemini
const genAI = new GoogleGenerativeAI(process.env.API_KEY);
const model = genAI.getGenerativeModel({ 
    model: "gemini-1.5-flash",
    systemInstruction: "Você é o Jarvis, um assistente virtual inteligente. Suas respostas devem ser extremamente curtas, diretas e concisas, ideais para serem lidas pela Alexa. Não use formatação markdown complexa ou listas longas. Responda sempre em português brasileiro de forma educada mas robótica."
});

/**
 * Chama a API do Gemini com um timeout de segurança para a Alexa (8s)
 */
async function callGemini(prompt) {
    const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout')), 6500)
    );

    try {
        const resultPromise = model.generateContent(prompt);
        const response = await Promise.race([resultPromise, timeout]);
        return response.response.text();
    } catch (error) {
        console.error('Erro no Gemini:', error);
        if (error.message === 'Timeout') {
            return "Desculpe, estou demorando um pouco para processar. Pode repetir?";
        }
        return "Tive um problema ao me conectar com meus sistemas centrais.";
    }
}

// Handlers da Alexa
const LaunchRequestHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type === 'LaunchRequest';
    },
    handle(handlerInput) {
        const speechText = 'Jarvis online. Como posso ajudar?';
        return handlerInput.responseBuilder
            .speak(speechText)
            .reprompt(speechText)
            .getResponse();
    }
};

const AskJarvisIntentHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type === 'IntentRequest'
            && handlerInput.requestEnvelope.request.intent.name === 'AskJarvisIntent';
    },
    async handle(handlerInput) {
        const query = handlerInput.requestEnvelope.request.intent.slots.query.value;
        
        if (!query) {
            return handlerInput.responseBuilder
                .speak("Não consegui ouvir sua pergunta. Pode repetir?")
                .reprompt("O que você deseja perguntar?")
                .getResponse();
        }

        const speechText = await callGemini(query);

        return handlerInput.responseBuilder
            .speak(speechText)
            .reprompt("Deseja algo mais?") // Mantém a sessão aberta
            .getResponse();
    }
};

const HelpIntentHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type === 'IntentRequest'
            && handlerInput.requestEnvelope.request.intent.name === 'AMAZON.HelpIntent';
    },
    handle(handlerInput) {
        const speechText = 'Você pode me perguntar qualquer coisa dizendo: pergunte ao Jarvis. Como posso ajudar?';
        return handlerInput.responseBuilder
            .speak(speechText)
            .reprompt(speechText)
            .getResponse();
    }
};

const CancelAndStopIntentHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type === 'IntentRequest'
            && (handlerInput.requestEnvelope.request.intent.name === 'AMAZON.CancelIntent'
                || handlerInput.requestEnvelope.request.intent.name === 'AMAZON.StopIntent');
    },
    handle(handlerInput) {
        const speechText = 'Jarvis desligando. Até logo.';
        return handlerInput.responseBuilder
            .speak(speechText)
            .withShouldEndSession(true)
            .getResponse();
    }
};

const SessionEndedRequestHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type === 'SessionEndedRequest';
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder.getResponse();
    }
};

const ErrorHandler = {
    canHandle() {
        return true;
    },
    handle(handlerInput, error) {
        console.log(`Erro tratado: ${error.message}`);
        const speechText = 'Desculpe, tive um erro ao processar seu pedido.';
        return handlerInput.responseBuilder
            .speak(speechText)
            .reprompt(speechText)
            .getResponse();
    }
};

// Configuração do App Express e Adapter
const skillBuilder = SkillBuilders.custom()
    .addRequestHandlers(
        LaunchRequestHandler,
        AskJarvisIntentHandler,
        HelpIntentHandler,
        CancelAndStopIntentHandler,
        SessionEndedRequestHandler
    )
    .addErrorHandlers(ErrorHandler)
    .create();

const app = express();
const adapter = new ExpressAdapter(skillBuilder, true, true); // true, true ativa a verificação de assinatura e timestamp

// Exportando para a Vercel
app.post('/api/skill', adapter.getRequestHandlers());

module.exports = app;
