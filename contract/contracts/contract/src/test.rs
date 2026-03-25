#![cfg(test)]
use super::*;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::{Address, Env};

#[test]
fn test_init() {
    let env = Env::default();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);

    client.init();

    assert_eq!(client.get_total_locked(), 0);
}

#[test]
fn test_basic_storage() {
    let env = Env::default();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);

    let user1 = Address::generate(&env);
    let user2 = Address::generate(&env);

    client.init();

    // Initial balance should be 0
    assert_eq!(client.get_vault_balance(&user1), 0);
    assert_eq!(client.get_vault_balance(&user2), 0);
    assert_eq!(client.get_total_locked(), 0);
}
