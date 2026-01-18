const TelegramBot = require('node-telegram-bot-api');
require('dotenv').config();
const fs = require('fs');
const path = require('path');

// ======================
// НАСТРОЙКИ
// ======================
const TOKEN = process.env.BOT_TOKEN;
const DATA_DIR = path.join(__dirname, 'data');
const USERS_DIR = path.join(DATA_DIR, 'users');
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');

// ======================
// НАСТРОЙКИ АДМИНИСТРАТОРА
// ======================
const ADMIN_ID = 7085289674; // ЗАМЕНИТЕ НА ВАШ ID!

// Создаем папки для данных
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(USERS_DIR)) fs.mkdirSync(USERS_DIR);
if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR);

// ======================
// СОСТОЯНИЯ ПОЛЬЗОВАТЕЛЕЙ
// ======================
const userStates = {};

// Вопросы анкеты (поэтапно) - ОБНОВЛЕННЫЕ
const questions = [
    // ЭТАП 1: Регистрация заявителя (обязательно)
    {
        id: 'applicant_name',
        text: 'ШАГ 1: ДАННЫЕ ЗАЯВИТЕЛЯ\n\n1. Ваше ФИО (полностью):',
        required: true
    },
    {
        id: 'applicant_phone',
        text: '2. Ваш контактный телефон для связи:',
        required: true,
        validate: (text) => {
            // Проверяем, что есть хотя бы 10 цифр
            const digits = text.replace(/\D/g, '');
            return digits.length >= 10;
        }
    },
    {
        id: 'applicant_email',
        text: '3. Ваша электронная почта (если есть):',
        required: false,
        validate: (text) => {
            if (!text || text === '-' || text.trim() === '') return true;
            // Простая проверка email
            return text.includes('@') && text.includes('.');
        }
    },
    {
        id: 'applicant_city',
        text: '4. Город проживания:',
        required: false
    },
    {
        id: 'relation',
        text: '5. Кем вы приходитесь военнослужащему?',
        required: true
    },
    
    // ЭТАП 2: Основная информация о военнослужащем
    {
        id: 'soldier_name',
        text: 'ШАГ 2: ДАННЫЕ ВОЕННОСЛУЖАЩЕГО\n\n6. ФИО военнослужащего (полностью):',
        required: true
    },
    {
        id: 'soldier_birthdate',
        text: '7. Дата рождения военнослужащего (ДД.ММ.ГГГГ):',
        required: true
    },
    {
        id: 'soldier_birthplace',
        text: '8. Место рождения военнослужащего:',
        required: false
    },
    {
        id: 'last_unit',
        text: '9. Последнее известное место службы (часть, подразделение, военкомат призыва):',
        required: true
    },
    {
        id: 'rank',
        text: '10. Звание военнослужащего:',
        required: false
    },
    {
        id: 'contract_date',
        text: '11. Дата призыва или подписания контракта (ДД.ММ.ГГГГ или примерный период):',
        required: false
    },
    {
        id: 'last_contact_date',
        text: '12. Дата последнего выхода на связь (ДД.ММ.ГГГГ или "неделю назад"):',
        required: true
    },
    {
        id: 'last_location',
        text: '13. Последнее известное местонахождение (населенный пункт, район, направление):',
        required: false
    },
    {
        id: 'soldier_phone',
        text: '14. Номер телефона военнослужащего:',
        required: false,
        validate: (text) => {
            // Если поле пустое или пользователь пропустил - OK
            if (!text || text === '-' || text.trim() === '') return true;
            // Если что-то ввели - проверяем формат
            const digits = text.replace(/\D/g, '');
            return digits.length >= 10;
        }
    },
    {
        id: 'special_marks',
        text: '15. Особые приметы военнослужащего:\n(шрамы, татуировки, хронические заболевания, особенности внешности)',
        required: false
    },
    {
        id: 'has_photo',
        text: '16. Есть ли фотография военнослужащего?\n(желательно в форме и в гражданской одежде)',
        required: false
    },
    
    // ЭТАП 3: Обстоятельства исчезновения
    {
        id: 'disappearance_date',
        text: 'ШАГ 3: ОБСТОЯТЕЛЬСТВА\n\n17. Дата, когда стало известно об исчезновении/потере связи (ДД.ММ.ГГГГ):',
        required: false
    },
    {
        id: 'taken_measures',
        text: '18. Какие меры уже были предприняты?\n(обращения в военкомат, часть, горячие линии, волонтерам)',
        required: false
    },
    {
        id: 'additional_info',
        text: '19. Что еще известно о местонахождении или обстоятельствах?\n(например, находился в госпитале, участвовал в операции)',
        required: false
    }
];

// ======================
// ИНИЦИАЛИЗАЦИЯ БОТА
// ======================
if (!TOKEN) {
    console.error('ОШИБКА: Добавьте BOT_TOKEN в файл .env');
    process.exit(1);
}

const bot = new TelegramBot(TOKEN, { 
    polling: true,
    request: {
        timeout: 30000
    }
});

console.log('===================================');
console.log('БОТ "МИРОТВОРЕЦ" ЗАПУЩЕН');
console.log('Данные сохраняются в:', DATA_DIR);
console.log('===================================');

// ======================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ======================

// Сохранение данных пользователя в файл
function saveUserData(userId, data) {
    const filename = path.join(USERS_DIR, 'user_' + userId + '_' + Date.now() + '.json');
    const fileData = {
        userId: userId,
        telegramUsername: data.telegramUsername,
        collectedAt: new Date().toISOString(),
        ...data
    };
    
    fs.writeFileSync(filename, JSON.stringify(fileData, null, 2), 'utf8');
    console.log('Данные сохранены:', filename);
    
    // Также сохраняем в общий файл анкет
    const formsDir = path.join(DATA_DIR, 'forms');
    if (!fs.existsSync(formsDir)) {
        fs.mkdirSync(formsDir);
    }
    
    const formFilename = path.join(formsDir, 
        new Date().toISOString().split('T')[0] + '_' + (data.applicant_name || 'неизвестно').replace(/[^\wа-яА-Я]/g, '_') + '.json');
    
    fs.writeFileSync(formFilename, JSON.stringify(fileData, null, 2), 'utf8');
}

// Сохранение фото - ИСПРАВЛЕННАЯ ВЕРСИЯ
function savePhoto(userId, fileId, caption = '') {
    const userPhotoDir = path.join(PHOTOS_DIR, 'user_' + userId);
    if (!fs.existsSync(userPhotoDir)) {
        fs.mkdirSync(userPhotoDir, { recursive: true });
    }
    
    const filename = path.join(userPhotoDir, 'photo_' + Date.now() + '.json');
    const photoData = {
        userId: userId,
        fileId: fileId,
        caption: caption,
        savedAt: new Date().toISOString()
    };
    
    fs.writeFileSync(filename, JSON.stringify(photoData, null, 2), 'utf8');
    console.log('Фото сохранено:', filename);
}

// Начало анкеты для пользователя
function startQuestionnaire(userId, chatId) {
    userStates[userId] = {
        step: 0,
        answers: {},
        chatId: chatId,
        history: [] // Сохраняем историю ответов для кнопки "Назад"
    };
    
    askQuestion(userId, chatId);
}

// Задать текущий вопрос
function askQuestion(userId, chatId) {
    const state = userStates[userId];
    const question = questions[state.step];
    
    // Создаем клавиатуру с кнопками в порядке: Отмена - Назад - Пропустить
    const keyboardButtons = [];
    
    // 1. Кнопка "Отмена" всегда слева
    keyboardButtons.push({ text: '❌ Отмена', callback_data: 'cancel_anketa' });
    
    // 2. Кнопка "Назад" посередине (если не первый вопрос)
    if (state.step > 0) {
        keyboardButtons.push({ text: '◀️ Назад', callback_data: 'prev_question' });
    }
    
    // 3. Кнопка "Пропустить" справа (если вопрос необязательный)
    if (!question.required) {
        keyboardButtons.push({ text: '⏭️ Пропустить', callback_data: 'skip_question' });
    }
    
    const replyMarkup = {
        inline_keyboard: [keyboardButtons]
    };
    
    // Отправляем вопрос с кнопками
    bot.sendMessage(chatId, question.text, { 
        parse_mode: 'Markdown',
        reply_markup: replyMarkup
    });
}

// Показать главное меню с inline-кнопками
function showMainMenu(chatId) {
    const menuText = 'Главное меню:';
    
    bot.sendMessage(chatId, menuText, {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: '📝 Заполнить анкету', callback_data: 'start_anketa' }]
            ]
        }
    });
}

// Вернуться к предыдущему вопросу
function goToPreviousQuestion(userId, chatId) {
    const state = userStates[userId];
    
    if (state.step > 0) {
        // Удаляем последний ответ из истории
        const lastQuestionId = questions[state.step - 1].id;
        delete state.answers[lastQuestionId];
        
        // Уменьшаем шаг
        state.step--;
        
        // Показываем предыдущий вопрос
        askQuestion(userId, chatId);
        return true;
    }
    return false;
}

// ======================
// ОТПРАВКА АДМИНИСТРАТОРУ
// ======================
function sendToAdmin(userId, userData) {
    // Если ID администратора не настроен
    if (!ADMIN_ID || ADMIN_ID === 123456789) {
        console.log('⚠️ ID администратора не настроен. Замените 123456789 на ваш ID в Telegram.');
        return;
    }
    
    try {
const message = `
🆕 *НОВАЯ АНКЕТА*

👤 *ЗАЯВИТЕЛЬ:*
ФИО: ${userData.applicant_name || 'не указано'}
Телефон: ${userData.applicant_phone || 'не указано'}
Email: ${userData.applicant_email || 'не указано'}
Город: ${userData.applicant_city || 'не указано'}
Кем приходится: ${userData.relation || 'не указано'}

🎖 *ВОЕННОСЛУЖАЩИЙ:*
ФИО: ${userData.soldier_name || 'не указано'}
Дата рождения: ${userData.soldier_birthdate || 'не указано'}
Место рождения: ${userData.soldier_birthplace || 'не указано'}
Место службы: ${userData.last_unit || 'не указано'}
Звание: ${userData.rank || 'не указано'}
Контракт с: ${userData.contract_date || 'не указано'}
Последняя связь: ${userData.last_contact_date || 'не указано'}
Последнее место: ${userData.last_location || 'не указано'}
Телефон ВС: ${userData.soldier_phone || 'не указано'}
🎯 *ОСОБЫЕ ПРИМЕТЫ:*
${userData.special_marks || 'не указано'}

📸 *ФОТОГРАФИИ:*
${userData.has_photo || 'не указано'}

⚠️ *ОБСТОЯТЕЛЬСТВА:*
Дата исчезновения: ${userData.disappearance_date || 'не указано'}
Принятые меры: ${userData.taken_measures || 'не указано'}
Доп. информация: ${userData.additional_info || 'не указано'}

📊 *СЛУЖЕБНОЕ:*
ID пользователя: ${userId}
Время: ${new Date().toLocaleString('ru-RU')}
Чат ID: ${userData.chatId || 'не указано'}
    `;
        
        // Отправляем сообщение
        bot.sendMessage(ADMIN_ID, message, { parse_mode: 'Markdown' })
            .then(() => {
                console.log('✅ Анкета отправлена админу!');
            })
            .catch(error => {
                console.error('❌ Ошибка отправки админу:', error.message);
                console.log('Проверьте:');
                console.log('1. Правильный ли ADMIN_ID?');
                console.log('2. Админ написал /start боту?');
                console.log('3. Админ не заблокировал бота?');
            });
        
    } catch (error) {
        console.error('❌ Ошибка в функции sendToAdmin:', error.message);
    }
}

// ======================
// ОБРАБОТЧИКИ КОМАНД
// ======================

// Команда /start
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const userName = msg.from.first_name || 'друг';
    
    const welcomeText = 'Приветствую, ' + userName + '!\n\nЯ - *Миротворец*. Помогаю в сборе информации о военнослужащих для организации поиска.\n\n*Что нужно сделать:*\n1. Нажмите кнопку "Заполнить анкету"\n2. Ответьте на вопросы (всего 19)\n3. Получите подтверждение\n\n*Конфиденциальность гарантирована.*';
    
    bot.sendMessage(chatId, welcomeText, { 
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [[
                { text: '📝 Начать заполнение анкеты', callback_data: 'start_anketa' }
            ]]
        }
    });
});

// Команда /anketa - начать анкету
bot.onText(/\/anketa/, (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    
    // Проверяем, не заполняет ли пользователь уже анкету
    if (userStates[userId] && userStates[userId].step !== undefined) {
        const currentStep = userStates[userId].step + 1;
        const totalSteps = questions.length;
        bot.sendMessage(chatId, 
            'Вы уже заполняете анкету. Текущий вопрос: ' + currentStep + ' из ' + totalSteps + '\n\nПродолжайте отвечать или отправьте /cancel чтобы начать заново.',
            {
                reply_markup: {
                    inline_keyboard: [[
                        { text: '🚫 Отменить заполнение', callback_data: 'cancel_anketa' }
                    ]]
                }
            });
        return;
    }
    
    const instructionText = 'ЗАПОЛНЕНИЕ АНКЕТЫ\n\nСтруктура анкеты:\n1. Данные заявителя (5 вопросов)\n2. Данные военнослужащего (11 вопросов)\n3. Обстоятельства исчезновения (3 вопроса)\n\nВсего вопросов: 19\n\nИнструкция:\n• Отвечайте на каждый вопрос одним сообщением\n• Для необязательных вопросов будет кнопка "Пропустить"\n• Кнопка "Назад" вернет к предыдущему вопросу\n• Можно отменить в любой момент\n\nПримерное время: 8-10 минут\n\nГотовы начать?';
    
    bot.sendMessage(chatId, instructionText, { 
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: '🚀 Начать заполнение', callback_data: 'start_anketa' }],
                [{ text: '❌ Отмена', callback_data: 'cancel_anketa' }]
            ]
        }
    });
});

// Команда /cancel - отмена
bot.onText(/\/cancel/, (msg) => {
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    
    if (userStates[userId]) {
        delete userStates[userId];
        bot.sendMessage(chatId, 'Заполнение анкеты отменено. Данные не сохранены.', {
            reply_markup: {
                inline_keyboard: [[
                    { text: '📝 Начать заново', callback_data: 'start_anketa' }
                ]]
            }
        });
    } else {
        bot.sendMessage(chatId, 'Нет активного заполнения анкеты.');
        showMainMenu(chatId);
    }
});

// Команда /menu
bot.onText(/\/menu/, (msg) => {
    showMainMenu(msg.chat.id);
});

// Команда /myid - узнать свой ID
bot.onText(/\/myid/, (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    
    bot.sendMessage(chatId, `👤 Ваш Telegram ID: \`${userId}\`\n\nСкопируйте этот номер и вставьте вместо 123456789 в коде бота.`, {
        parse_mode: 'Markdown'
    });
});




// ======================
// ОБРАБОТКА INLINE-КНОПОК
// ======================
bot.on('callback_query', (callbackQuery) => {
    const msg = callbackQuery.message;
    const userId = callbackQuery.from.id;
    const chatId = msg.chat.id;
    const data = callbackQuery.data;
    
    // Всегда подтверждаем нажатие
    bot.answerCallbackQuery(callbackQuery.id);
    
    switch(data) {
        case 'start_anketa':
            // Убираем кнопки с предыдущего сообщения
            bot.editMessageReplyMarkup(
                { inline_keyboard: [] },
                { chat_id: chatId, message_id: msg.message_id }
            );
            
            // Начинаем анкету
            bot.sendMessage(chatId, '✅ Начинаем заполнение анкеты...\n\n_Отвечайте на вопросы последовательно. Можно вернуться к предыдущему вопросу кнопкой "Назад"._', {
                parse_mode: 'Markdown'
            });
            
            setTimeout(() => {
                startQuestionnaire(userId, chatId);
            }, 800);
            break;
            
        case 'cancel_anketa':
            // Убираем кнопки
            bot.editMessageReplyMarkup(
                { inline_keyboard: [] },
                { chat_id: chatId, message_id: msg.message_id }
            );
            
            // Отменяем анкету
            if (userStates[userId]) {
                delete userStates[userId];
            }
            
            bot.sendMessage(chatId, 'Заполнение анкеты отменено.', {
                reply_markup: {
                    inline_keyboard: [[
                        { text: '📝 Начать заново', callback_data: 'start_anketa' },
                        { text: '🏠 В меню', callback_data: 'main_menu' }
                    ]]
                }
            });
            break;
            
        case 'skip_question':
            // Убираем кнопки пропуска
            bot.editMessageReplyMarkup(
                { inline_keyboard: [] },
                { chat_id: chatId, message_id: msg.message_id }
            );
            
            // Пропускаем текущий вопрос
            if (userStates[userId]) {
                const state = userStates[userId];
                const currentQuestion = questions[state.step];
                
                state.answers[currentQuestion.id] = null;
                state.step++;
                
                if (state.step < questions.length) {
                    askQuestion(userId, chatId);
                } else {
                    // Анкета завершена
                    completeQuestionnaire(userId, chatId);
                }
            }
            break;
            
        case 'prev_question':
            // Убираем кнопки
            bot.editMessageReplyMarkup(
                { inline_keyboard: [] },
                { chat_id: chatId, message_id: msg.message_id }
            );
            
            // Возвращаемся к предыдущему вопросу
            if (goToPreviousQuestion(userId, chatId)) {
                bot.answerCallbackQuery(callbackQuery.id, { text: 'Возвращаемся к предыдущему вопросу' });
            } else {
                bot.answerCallbackQuery(callbackQuery.id, { text: 'Это первый вопрос' });
            }
            break;
            
        case 'main_menu':
            showMainMenu(chatId);
            break;
    }
});

// Завершение анкеты
function completeQuestionnaire(userId, chatId) {
    const state = userStates[userId];
    
    if (!state) {
        bot.sendMessage(chatId, 'Ошибка: данные не найдены.');
        return;
    }
    
    const userData = {
        ...state.answers,
        telegramUsername: '@' + state.chatId,
        chatId: chatId
    };
    
    // Сохраняем данные
    saveUserData(userId, userData);

    // Отправляем уведомление администратору
    sendToAdmin(userId, userData);
    
    // Отправляем итоговое сообщение
    const summaryText = 'АНКЕТА УСПЕШНО ЗАПОЛНЕНА!\n\nСпасибо за вашу помощь!\n\nДанные сохранены:\n• Заявитель: ' + (userData.applicant_name || 'не указано') + '\n• Военнослужащий: ' + (userData.soldier_name || 'не указано') + '\n• Заполнено вопросов: 19\n• Дата: ' + new Date().toLocaleString('ru-RU') + '\n\nОТПРАВКА ФОТОГРАФИЙ\n\nВы можете отправить в этот чат:\n• Фото паспорта военнослужащего\n• Фото военного билета\n• Фотографию военнослужащего\n• Другие документы\n\nФото будут привязаны к вашей анкете и сохранены.\n\nЧто дальше:\nИнформация будет обработана. С вами свяжутся по указанному телефону.';
    
    bot.sendMessage(chatId, summaryText, { 
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: '📝 Заполнить еще анкету', callback_data: 'start_anketa' }],
                [{ text: '🏠 Главное меню', callback_data: 'main_menu' }]
            ]
        }
    });
    
    // Удаляем состояние пользователя
    delete userStates[userId];
}

// ======================
// ОБРАБОТКА ОТВЕТОВ НА ВОПРОСЫ
// ======================
bot.on('message', (msg) => {
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    const text = msg.text;
    
    // Игнорируем команды
    if (text && text.startsWith('/')) return;
    
    // Обработка ответов на вопросы анкеты
    if (userStates[userId] && userStates[userId].step !== undefined) {
        const state = userStates[userId];
        const currentQuestion = questions[state.step];
        
        // Проверка обязательных полей
        if ((!text || text.trim() === '') && currentQuestion.required) {
            bot.sendMessage(chatId, 'Это обязательный вопрос. Пожалуйста, ответьте.', {
                parse_mode: 'Markdown'
            });
            return;
        }
        
        // Проверка валидации для телефона заявителя
        if (text && currentQuestion.id === 'applicant_phone' && currentQuestion.validate && !currentQuestion.validate(text)) {
            bot.sendMessage(chatId, 'Пожалуйста, введите телефон правильно.\nНужно хотя бы 10 цифр.\nПример: +7 999 123-45-67', {
                parse_mode: 'Markdown'
            });
            return;
        }
        
        // Проверка валидации для email
        if (text && currentQuestion.id === 'applicant_email' && currentQuestion.validate && !currentQuestion.validate(text) && text !== '-') {
            bot.sendMessage(chatId, 'Пожалуйста, проверьте формат email.\nПример: ivanov@mail.ru\nИли нажмите "Пропустить этот вопрос"', {
                parse_mode: 'Markdown'
            });
            return;
        }
        
        // Проверка валидации для телефона военнослужащего
        if (text && currentQuestion.id === 'soldier_phone' && currentQuestion.validate && !currentQuestion.validate(text)) {
            bot.sendMessage(chatId, 'Пожалуйста, введите телефон правильно или пропустите вопрос.\nНужно хотя бы 10 цифр.\nПример: +7 999 123-45-67\nИли нажмите "Пропустить этот вопрос"', {
                parse_mode: 'Markdown'
            });
            return;
        }
        
        // Сохраняем ответ
        state.answers[currentQuestion.id] = text ? text.trim() : null;
        
        // Переход к следующему вопросу
        state.step++;
        
        if (state.step < questions.length) {
            askQuestion(userId, chatId);
        } else {
            // Анкета завершена
            completeQuestionnaire(userId, chatId);
        }
    }
});

// ======================
// ОБРАБОТКА ФОТОГРАФИЙ
// ======================
bot.on('photo', (msg) => {
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    const photo = msg.photo;
    
    // Берем самое большое фото (последний элемент массива)
    const fileId = photo[photo.length - 1].file_id;
    const caption = msg.caption || 'Фото от пользователя';
    
    // Сохраняем информацию о фото
    savePhoto(userId, fileId, caption);
    
    // ⬇️ ПЕРЕСЫЛАЕМ ФОТО АДМИНУ ⬇️
    if (ADMIN_ID && ADMIN_ID !== 123456789) {
        // Пересылаем само фото
        bot.forwardMessage(ADMIN_ID, chatId, msg.message_id)
            .then(() => {
                console.log('✅ Фото переслано админу');
            })
            .catch(error => {
                console.error('❌ Ошибка пересылки фото:', error.message);
                // Если не получается переслать, отправляем file_id
                bot.sendMessage(ADMIN_ID, `📸 Пользователь ${userId} отправил фото, но не удалось переслать. File ID: ${fileId}`);
            });
    }
    
    // Подтверждаем пользователю
    bot.sendMessage(chatId, '✅ Фото получено и сохранено. Спасибо!', {
        reply_markup: {
            inline_keyboard: [[
                { text: 'Заполнить анкету', callback_data: 'start_anketa' }
            ]]
        }
    });
});

// ======================
// ОБРАБОТКА ДОКУМЕНТОВ
// ======================
bot.on('document', (msg) => {
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    const document = msg.document;
    
    const fileId = document.file_id;
    const fileName = document.file_name || 'документ';
    const caption = msg.caption || 'Документ от пользователя';
    
    // Сохраняем информацию о документе
    savePhoto(userId, fileId, caption);
    
    // ⬇️ ПЕРЕСЫЛАЕМ ДОКУМЕНТ АДМИНУ ⬇️
    if (ADMIN_ID && ADMIN_ID !== 123456789) {
        // Пересылаем сам документ
        bot.forwardMessage(ADMIN_ID, chatId, msg.message_id)
            .then(() => {
                console.log('✅ Документ переслан админу');
            })
            .catch(error => {
                console.error('❌ Ошибка пересылки документа:', error.message);
                bot.sendMessage(ADMIN_ID, `📎 Пользователь ${userId} отправил документ: ${fileName}\nFile ID: ${fileId}`);
            });
    }
    
    // Подтверждаем пользователю
    bot.sendMessage(chatId, `✅ Документ "${fileName}" получен и сохранен. Спасибо!`, {
        reply_markup: {
            inline_keyboard: [[
                { text: 'Заполнить анкету', callback_data: 'start_anketa' }
            ]]
        }
    });
});

// ======================
// ОБРАБОТКА ОШИБОК
// ======================
bot.on('polling_error', (error) => {
    console.error('Ошибка опроса:', error.message);
});

bot.on('webhook_error', (error) => {
    console.error('Ошибка вебхука:', error.message);
});

// Остановка бота
process.on('SIGINT', () => {
    console.log('\n===================================');
    console.log('Остановка бота...');
    console.log('Активных пользователей:', Object.keys(userStates).length);
    console.log('Данные сохраняются в:', DATA_DIR);
    console.log('===================================');
    process.exit(0);
});

console.log('Бот готов! Работает на ПК и телефонах.');
console.log('Тестируйте: /start');
console.log('Всего вопросов в анкете:', questions.length);
console.log('Папка для фото:', PHOTOS_DIR);