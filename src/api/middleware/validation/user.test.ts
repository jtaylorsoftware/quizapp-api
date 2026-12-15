import { z } from 'zod'
import { schemaErrors } from '@test-helpers/validation'
import {
  authorizeUserBody,
  authorizeUserBodyV2,
  changePasswordBody,
  checkEmail,
  checkPassword,
  checkPasswordV2,
  checkRole,
  checkUsername,
  registerUserBody,
} from './user'

describe('user validators', () => {
  describe('checkRole', () => {
    const roleBody = z.object({ role: checkRole })

    it.each(['teacher', 'student'])('should pass %p', (role) => {
      expect(schemaErrors(roleBody, { role })).toEqual([])
    })

    it.each([undefined, null, '', 'admin', ['teacher'], 1])(
      'should report role %p once',
      (role) => {
        expect(schemaErrors(roleBody, { role })).toHaveLength(1)
      }
    )
  })

  describe('checkEmail', () => {
    const emailBody = z.object({ email: checkEmail })

    it('should pass an email', () => {
      expect(schemaErrors(emailBody, { email: 'user@example.com' })).toEqual([])
    })

    it.each([undefined, 'not-an-email', ['user@example.com'], 5])(
      'should report email %p once',
      (email) => {
        expect(schemaErrors(emailBody, { email })).toHaveLength(1)
      }
    )
  })

  describe('checkUsername and checkPassword', () => {
    it.each([
      ['username', checkUsername, 'username1'],
      ['password', checkPassword, 'password'],
    ])('should accept only a string %s', (field, check, valid) => {
      const body = z.object({ [field]: check })
      expect(schemaErrors(body, { [field]: valid })).toEqual([])
      for (const value of [undefined, [valid], 12345678]) {
        expect(schemaErrors(body, { [field]: value })).toHaveLength(1)
      }
    })

    it('should report a username that breaks several rules once', () => {
      expect(
        schemaErrors(z.object({ username: checkUsername }), { username: 'ab!' })
      ).toHaveLength(1)
    })
  })

  describe('password length', () => {
    const body = z.object({ password: checkPassword })

    it('should accept up to 64 bytes', () => {
      expect(schemaErrors(body, { password: 'a'.repeat(64) })).toEqual([])
      // 'é' is two bytes in UTF-8
      expect(schemaErrors(body, { password: 'é'.repeat(32) })).toEqual([])
    })

    it('should report a password over 64 bytes once, even within 64 characters', () => {
      expect(schemaErrors(body, { password: 'a'.repeat(65) })).toHaveLength(1)
      expect(schemaErrors(body, { password: 'é'.repeat(33) })).toHaveLength(1)
    })

    it('should keep v2 at 20 characters', () => {
      const bodyV2 = z.object({ password: checkPasswordV2 })
      expect(schemaErrors(bodyV2, { password: 'a'.repeat(20) })).toEqual([])
      expect(schemaErrors(bodyV2, { password: 'a'.repeat(21) })).toHaveLength(1)
    })
  })

  describe('auth fields', () => {
    const valid = { username: 'value', password: 'value' }

    it.each([
      ['username', 'a'.repeat(51)],
      ['password', 'a'.repeat(65)],
    ])('should accept only a non-empty string %s', (field, tooLong) => {
      expect(schemaErrors(authorizeUserBody, valid)).toEqual([])
      for (const value of [undefined, '', ['value'], 12345, tooLong]) {
        expect(
          schemaErrors(authorizeUserBody, { ...valid, [field]: value })
        ).toEqual([expect.objectContaining({ field })])
      }
    })

    it('should accept a 64-byte password, and in v2 only 50 characters', () => {
      const password = 'a'.repeat(64)
      expect(schemaErrors(authorizeUserBody, { ...valid, password })).toEqual(
        []
      )
      expect(schemaErrors(authorizeUserBodyV2, { ...valid, password })).toEqual(
        [expect.objectContaining({ field: 'password' })]
      )
    })
  })

  describe('changePasswordBody', () => {
    it('should require the current password', () => {
      expect(
        schemaErrors(changePasswordBody, { password: 'new-password' })
      ).toEqual([
        expect.objectContaining({
          field: 'currentPassword',
          message: 'Please enter your current password.',
        }),
      ])
    })
  })

  describe('registerUserBody', () => {
    it('should report every missing field in order', () => {
      expect(
        schemaErrors(registerUserBody, {}).map((error) => error.field)
      ).toEqual(['username', 'email', 'password', 'role'])
    })
  })
})
