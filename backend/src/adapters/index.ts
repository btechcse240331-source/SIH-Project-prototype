interface FieldMapping {
  // maps canonical -> native
  canonicalToNative: Record<string, string>;
  // maps native -> canonical
  nativeToCanonical: Record<string, string>;
}

const mappings: Record<string, FieldMapping> = {
  IDENTITY: {
    canonicalToNative: {
      name: 'citizenName',
      dob: 'birthDate',
      mobile: 'cellNumber',
      email: 'emailAddr',
      address: 'residenceAddress',
      income: 'declaredIncome'
    },
    nativeToCanonical: {
      citizenName: 'name',
      birthDate: 'dob',
      cellNumber: 'mobile',
      emailAddr: 'email',
      residenceAddress: 'address',
      declaredIncome: 'income'
    }
  },
  PAN: {
    canonicalToNative: {
      name: 'holderName',
      dob: 'birthDay',
      mobile: 'phoneNum',
      email: 'mailId',
      address: 'billingAddress',
      income: 'yearlyIncome'
    },
    nativeToCanonical: {
      holderName: 'name',
      birthDay: 'dob',
      phoneNum: 'mobile',
      mailId: 'email',
      billingAddress: 'address',
      yearlyIncome: 'income'
    }
  },
  TRANSPORT: {
    canonicalToNative: {
      name: 'driverName',
      dob: 'licenceDob',
      mobile: 'contactMobile',
      email: 'contactEmail',
      address: 'primaryAddress',
      income: 'incomeLimit'
    },
    nativeToCanonical: {
      driverName: 'name',
      licenceDob: 'dob',
      contactMobile: 'mobile',
      contactEmail: 'email',
      primaryAddress: 'address',
      incomeLimit: 'income'
    }
  },
  REVENUE: {
    canonicalToNative: {
      name: 'taxpayerName',
      dob: 'dobString',
      mobile: 'contactPhone',
      email: 'userEmail',
      address: 'taxAddress',
      income: 'declaredRevenue'
    },
    nativeToCanonical: {
      taxpayerName: 'name',
      dobString: 'dob',
      contactPhone: 'mobile',
      userEmail: 'email',
      taxAddress: 'address',
      declaredRevenue: 'income'
    }
  },
  MUNICIPAL: {
    canonicalToNative: {
      name: 'residentName',
      dob: 'residentDob',
      mobile: 'residentMobile',
      email: 'residentEmail',
      address: 'propertyAddress',
      income: 'householdIncome'
    },
    nativeToCanonical: {
      residentName: 'name',
      residentDob: 'dob',
      residentMobile: 'mobile',
      residentEmail: 'email',
      propertyAddress: 'address',
      householdIncome: 'income'
    }
  },
  WELFARE: {
    canonicalToNative: {
      name: 'beneficiaryName',
      dob: 'beneficiaryDob',
      mobile: 'beneficiaryMobile',
      email: 'beneficiaryEmail',
      address: 'deliveryAddress',
      income: 'annualIncome'
    },
    nativeToCanonical: {
      beneficiaryName: 'name',
      beneficiaryDob: 'dob',
      beneficiaryMobile: 'mobile',
      beneficiaryEmail: 'email',
      deliveryAddress: 'address',
      annualIncome: 'income'
    }
  }
};

/**
 * Translates a canonical schema field (e.g. 'name') to the department's native database representation.
 */
export function toNative(deptCode: string, canonicalField: string): string {
  const normCode = deptCode.toUpperCase();
  const normField = canonicalField.toLowerCase();
  
  const deptMapping = mappings[normCode];
  if (!deptMapping) return canonicalField;

  return deptMapping.canonicalToNative[normField] || canonicalField;
}

/**
 * Translates a department's native database field name (e.g. 'citizenName') back into the canonical schema.
 */
export function toCanonical(deptCode: string, nativeField: string): string {
  const normCode = deptCode.toUpperCase();
  
  const deptMapping = mappings[normCode];
  if (!deptMapping) return nativeField;

  return deptMapping.nativeToCanonical[nativeField] || nativeField;
}

/**
 * Returns the mapping definitions across all registries for admin demo purposes.
 */
export function getMappingTable() {
  const table: Record<string, Record<string, string>> = {};
  for (const dept of Object.keys(mappings)) {
    table[dept] = mappings[dept].canonicalToNative;
  }
  return table;
}

/**
 * Registers a new adapter mapping dynamically at runtime.
 */
export function registerMapping(deptCode: string, canonicalToNative: Record<string, string>) {
  const normCode = deptCode.toUpperCase();
  const nativeToCanonical: Record<string, string> = {};
  for (const [k, v] of Object.entries(canonicalToNative)) {
    nativeToCanonical[v] = k;
  }
  mappings[normCode] = {
    canonicalToNative,
    nativeToCanonical
  };
  console.log(`[Adapter] Registered dynamic mapping for department code: "${normCode}"`);
}

