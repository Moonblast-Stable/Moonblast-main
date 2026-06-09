import {
  Keypair,
  Horizon,
  Networks,
  TransactionBuilder,
  Operation,
  Asset,
  Memo,
} from '@stellar/stellar-sdk'
import { logger } from '../logger.js'

const HORIZON_URL = 'https://horizon-testnet.stellar.org'
const server = new Horizon.Server(HORIZON_URL)

/**
 * Get balances for a Stellar public key.
 * Throws on network failure so callers can surface the error properly.
 */
export async function getBalance(publicKey) {
  try {
    const account = await server.loadAccount(publicKey)
    return account.balances.map((b) => ({
      asset: b.asset_type === 'native' ? 'XLM' : b.asset_code,
      balance: b.balance,
      issuer: b.asset_issuer || null,
    }))
  } catch (err) {
    logger.warn('wallet_balance_fetch_failed', { publicKey, error: err.message })
    throw err
  }
}

/**
 * Get a Keypair from a secret key string.
 */
export function getKeypair(secretKey) {
  return Keypair.fromSecret(secretKey)
}

/**
 * Send an XLM payment between two wallets.
 * Returns a result object; does not throw on payment failure.
 */
export async function sendPayment(senderSecret, recipientPublic, amount, memo = '') {
  try {
    const senderKeypair = Keypair.fromSecret(senderSecret)
    const senderAccount = await server.loadAccount(senderKeypair.publicKey())

    const txBuilder = new TransactionBuilder(senderAccount, {
      fee: '100',
      networkPassphrase: Networks.TESTNET,
    })

    txBuilder.addOperation(
      Operation.payment({
        destination: recipientPublic,
        asset: Asset.native(),
        amount: String(amount),
      })
    )

    if (memo) {
      txBuilder.addMemo(Memo.text(memo.slice(0, 28)))
    }

    txBuilder.setTimeout(30)
    const tx = txBuilder.build()
    tx.sign(senderKeypair)

    const result = await server.submitTransaction(tx)
    return {
      success: true,
      txHash: result.hash,
      ledger: result.ledger,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${result.hash}`,
    }
  } catch (err) {
    logger.error('wallet_payment_failed', { recipientPublic, amount, error: err.message })
    return { success: false, error: err.message }
  }
}

/**
 * Fund a wallet via Friendbot (testnet only).
 */
export async function fundWithFriendbot(publicKey) {
  try {
    const response = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`)
    const data = await response.json()
    return { success: true, data }
  } catch (err) {
    logger.warn('friendbot_fund_failed', { publicKey, error: err.message })
    return { success: false, error: err.message }
  }
}

/**
 * Get recent transactions for a wallet, with their operations.
 * Throws on network failure so callers can surface the error properly.
 */
export async function getTransactions(publicKey, limit = 10, cursor = null, order = 'desc') {
  try {
    let query = server.transactions().forAccount(publicKey).order(order).limit(limit)

    if (cursor) {
      query = query.cursor(cursor)
    }

    const txs = await query.call()

    const decorated = await Promise.all(
      txs.records.map(async (tx) => {
        let operations = []
        try {
          const opsResp = await server
            .operations()
            .forTransaction(tx.hash)
            .order('asc')
            .limit(10)
            .call()

          operations = opsResp.records.map((op) => {
            const assetCode =
              op.asset_type === 'native'
                ? 'XLM'
                : op.asset_code || op.selling_asset_code || op.buying_asset_code || null

            const amount =
              op.amount ||
              op.starting_balance ||
              op.send_amount ||
              op.dest_amount ||
              op.buy_amount ||
              op.source_amount ||
              null

            return {
              id: op.id,
              type: op.type,
              amount,
              assetCode,
              from: op.from || op.source_account || null,
              to: op.to || op.account || op.destination || null,
            }
          })
        } catch (err) {
          logger.warn('wallet_ops_fetch_failed', { txHash: tx.hash, error: err.message })
        }

        return {
          hash: tx.hash,
          pagingToken: tx.paging_token,
          ledger: tx.ledger,
          createdAt: tx.created_at,
          memo: tx.memo || null,
          memoType: tx.memo_type || null,
          feeCharged: tx.fee_charged,
          operationCount: tx.operation_count,
          successful: tx.successful,
          operations,
          explorerUrl: `https://stellar.expert/explorer/testnet/tx/${tx.hash}`,
        }
      })
    )

    return decorated
  } catch (err) {
    logger.error('wallet_transactions_fetch_failed', { publicKey, error: err.message })
    throw err
  }
}
