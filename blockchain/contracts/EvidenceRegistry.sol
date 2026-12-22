// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

contract EvidenceRegistry {
    struct Registration {
        address submitter;
        uint256 timestamp;
        bool exists;
    }

    mapping(bytes32 => Registration) private registrations;

    function register(bytes32 digest) external {
        require(!registrations[digest].exists, "Digest already registered");

        registrations[digest] = Registration({
            submitter: msg.sender,
            timestamp: block.timestamp,
            exists: true
        });
    }

    function lookup(bytes32 digest)
        external
        view
        returns (bool exists, address submitter, uint256 timestamp)
    {
        Registration storage record = registrations[digest];
        return (record.exists, record.submitter, record.timestamp);
    }
}
