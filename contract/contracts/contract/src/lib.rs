#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Map, String};

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    VaultBalances,
    TotalLocked,
    TransferCount,
}

#[contracttype]
#[derive(Clone)]
pub struct Transfer {
    pub from: Address,
    pub token: Address,
    pub amount: i128,
    pub destination: String,
    pub timestamp: u64,
    pub completed: bool,
}

#[contract]
pub struct Contract;

#[contractimpl]
impl Contract {
    pub fn init(env: Env) {
        env.storage()
            .instance()
            .set(&DataKey::VaultBalances, &Map::<Address, i128>::new(&env));
        env.storage().instance().set(&DataKey::TotalLocked, &0i128);
        env.storage().instance().set(&DataKey::TransferCount, &0u64);
    }

    pub fn deposit(env: Env, from: Address, token: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0, "amount must be positive");

        // Transfer tokens from user to contract
        soroban_sdk::token::Client::new(&env, &token).transfer(
            &from,
            &env.current_contract_address(),
            &amount,
        );

        // Update vault balance
        let mut balances: Map<Address, i128> = env
            .storage()
            .instance()
            .get(&DataKey::VaultBalances)
            .unwrap();
        let current = balances.get(from.clone()).unwrap_or(0);
        balances.set(from.clone(), current + amount);
        env.storage()
            .instance()
            .set(&DataKey::VaultBalances, &balances);

        // Update total locked
        let total: i128 = env.storage().instance().get(&DataKey::TotalLocked).unwrap();
        env.storage()
            .instance()
            .set(&DataKey::TotalLocked, &(total + amount));
    }

    pub fn withdraw(env: Env, to: Address, token: Address, amount: i128) {
        to.require_auth();
        assert!(amount > 0, "amount must be positive");

        // Check vault balance
        let mut balances: Map<Address, i128> = env
            .storage()
            .instance()
            .get(&DataKey::VaultBalances)
            .unwrap();
        let current = balances.get(to.clone()).unwrap_or(0);
        assert!(current >= amount, "insufficient vault balance");

        // Update vault balance
        balances.set(to.clone(), current - amount);
        env.storage()
            .instance()
            .set(&DataKey::VaultBalances, &balances);

        // Update total locked
        let total: i128 = env.storage().instance().get(&DataKey::TotalLocked).unwrap();
        env.storage()
            .instance()
            .set(&DataKey::TotalLocked, &(total - amount));

        // Transfer tokens from contract to user
        soroban_sdk::token::Client::new(&env, &token).transfer(
            &env.current_contract_address(),
            &to,
            &amount,
        );
    }

    pub fn initiate_bridge(
        env: Env,
        from: Address,
        token: Address,
        amount: i128,
        destination: String,
    ) -> u64 {
        from.require_auth();
        assert!(amount > 0, "amount must be positive");

        // Transfer tokens from user to contract
        soroban_sdk::token::Client::new(&env, &token).transfer(
            &from,
            &env.current_contract_address(),
            &amount,
        );

        // Update vault balance
        let mut balances: Map<Address, i128> = env
            .storage()
            .instance()
            .get(&DataKey::VaultBalances)
            .unwrap();
        let current = balances.get(from.clone()).unwrap_or(0);
        balances.set(from.clone(), current + amount);
        env.storage()
            .instance()
            .set(&DataKey::VaultBalances, &balances);

        // Update total locked
        let total: i128 = env.storage().instance().get(&DataKey::TotalLocked).unwrap();
        env.storage()
            .instance()
            .set(&DataKey::TotalLocked, &(total + amount));

        // Generate transfer ID
        let mut count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TransferCount)
            .unwrap();
        count += 1;
        env.storage()
            .instance()
            .set(&DataKey::TransferCount, &count);

        // Store transfer record (using persistent storage with transfer ID as key)
        let transfer = Transfer {
            from: from.clone(),
            token,
            amount,
            destination,
            timestamp: env.ledger().timestamp(),
            completed: false,
        };
        env.storage().persistent().set(&count, &transfer);

        count
    }

    pub fn complete_bridge(env: Env, transfer_id: u64, recipient: Address) {
        recipient.require_auth();

        let mut transfer: Transfer = env
            .storage()
            .persistent()
            .get(&transfer_id)
            .unwrap_or_else(|| panic!("transfer not found"));
        assert!(!transfer.completed, "transfer already completed");

        // Mark as completed
        transfer.completed = true;
        env.storage().persistent().set(&transfer_id, &transfer);

        // Deduct from vault
        let mut balances: Map<Address, i128> = env
            .storage()
            .instance()
            .get(&DataKey::VaultBalances)
            .unwrap();
        let current = balances.get(recipient.clone()).unwrap_or(0);
        assert!(
            current >= transfer.amount,
            "insufficient vault balance for withdrawal"
        );
        balances.set(recipient.clone(), current - transfer.amount);
        env.storage()
            .instance()
            .set(&DataKey::VaultBalances, &balances);

        // Update total locked
        let total: i128 = env.storage().instance().get(&DataKey::TotalLocked).unwrap();
        env.storage()
            .instance()
            .set(&DataKey::TotalLocked, &(total - transfer.amount));

        // Transfer tokens to recipient
        soroban_sdk::token::Client::new(&env, &transfer.token).transfer(
            &env.current_contract_address(),
            &recipient,
            &transfer.amount,
        );
    }

    pub fn get_vault_balance(env: Env, user: Address) -> i128 {
        let balances: Map<Address, i128> = env
            .storage()
            .instance()
            .get(&DataKey::VaultBalances)
            .unwrap();
        balances.get(user).unwrap_or(0)
    }

    pub fn get_total_locked(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalLocked)
            .unwrap_or(0)
    }

    pub fn get_bridge_transfer(env: Env, transfer_id: u64) -> Transfer {
        env.storage()
            .persistent()
            .get(&transfer_id)
            .unwrap_or_else(|| panic!("transfer not found"))
    }
}

mod test;
