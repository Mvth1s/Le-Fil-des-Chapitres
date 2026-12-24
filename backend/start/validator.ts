import vine, { SimpleMessagesProvider } from '@vinejs/vine'
import { FRENCH_MESSAGES } from '#validators/french_messages'

/*
| Messages de validation en francais. Un validator retient le fournisseur de
| messages au moment ou il est compile : ce fichier est donc le premier des
| preloads (adonisrc.ts), avant tout import de validator.
*/
vine.messagesProvider = new SimpleMessagesProvider(FRENCH_MESSAGES)
